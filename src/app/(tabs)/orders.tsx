import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Package,
  Truck,
  Store,
  CheckCircle2,
  MapPin,
  Phone,
  MessageSquare,
  X,
  Search,
} from 'lucide-react-native';
import sellerOrderService, { SellerOrder, SellerOrderStatus } from '@/services/orderService';
import { chatService } from '@/services/chatService';
import { API_BASE_URL } from '@/services/api';
import { JobCardSkeleton } from '@/components/common/NexoraShimmer';
import { NexoraColors, Radius, Shadows } from '@/constants/theme';

export default function SellerOrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<'active' | 'completed' | 'cancelled'>('active');
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'all' | 'delivery' | 'pickup'>('all');

  const filteredOrders = React.useMemo(() => {
    return orders.filter((o) => {
      const matchType =
        fulfillmentFilter === 'all' || o.fulfillmentType === fulfillmentFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        o.orderNumber?.toLowerCase().includes(q) ||
        o.customer?.name?.toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [orders, fulfillmentFilter, searchQuery]);

  // Tracking modal for shipping
  const [shipModalOrder, setShipModalOrder] = useState<SellerOrder | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrier, setCarrier] = useState('Local Courier');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const data = await sellerOrderService.getSellerOrders(activeTab);
      setOrders(data);
    } catch (err) {
      console.warn('Failed to fetch seller orders:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    setLoading(true);
    fetchOrders();
  }, [fetchOrders]);

  // Real-time Socket.IO listener for new orders
  useEffect(() => {
    let socket: Socket | null = null;
    let isMounted = true;
    const connect = async () => {
      try {
        const token = await AsyncStorage.getItem('nexora_provider_token');
        if (!token || !isMounted) return;
        const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
        socket = io(socketUrl, { auth: { token }, transports: ['websocket', 'polling'] });
        socket.on('order:new', (payload: any) => {
          Alert.alert('New Product Order!', `Order ${payload?.orderNumber || ''} received.`);
          if (isMounted) fetchOrders();
        });
      } catch {
        // Ignore
      }
    };
    connect();
    return () => {
      isMounted = false;
      if (socket) socket.disconnect();
    };
  }, [fetchOrders]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  };

  const handleAdvanceStatus = async (
    order: SellerOrder,
    nextStatus: SellerOrderStatus,
    extra?: { trackingNumber?: string; carrier?: string }
  ) => {
    setUpdatingId(order._id);
    try {
      await sellerOrderService.updateOrderStatus(order._id, nextStatus, extra);
      setShipModalOrder(null);
      setTrackingNumber('');
      await fetchOrders();
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Unable to update order status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 16 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color="#ffffff" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.headerTitle}>Product Orders &amp; Fulfillment</Text>
          <Text style={styles.headerSub}>Manage deliveries, pickups &amp; payouts</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {(['active', 'completed', 'cancelled'] as const).map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.tabPill, activeTab === t && styles.tabPillActive]}
            onPress={() => setActiveTab(t)}
          >
            <Text style={[styles.tabText, activeTab === t && styles.tabTextActive]}>
              {t === 'active' ? 'Active' : t === 'completed' ? 'Delivered' : 'Cancelled'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Search & Fulfillment Filters */}
      <View style={styles.filterBar}>
        <View style={styles.searchWrap}>
          <Search size={15} color="#94a3b8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search Order # or buyer..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X size={14} color="#64748b" />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.filterChipsRow}>
          {[
            { key: 'all', label: 'All' },
            { key: 'delivery', label: 'Delivery' },
            { key: 'pickup', label: 'Pickup' },
          ].map((ft) => (
            <TouchableOpacity
              key={ft.key}
              style={[
                styles.filterChip,
                fulfillmentFilter === ft.key && styles.filterChipActive,
              ]}
              onPress={() => setFulfillmentFilter(ft.key as any)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  fulfillmentFilter === ft.key && styles.filterChipTextActive,
                ]}
              >
                {ft.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <JobCardSkeleton />
          <JobCardSkeleton />
          <JobCardSkeleton />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 95 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {filteredOrders.length === 0 ? (
            <View style={styles.emptyBox}>
              <Package size={40} color="#94a3b8" />
              <Text style={styles.emptyTitle}>No {activeTab} Orders</Text>
              <Text style={styles.emptySub}>
                {orders.length === 0
                  ? 'Incoming product purchases from customers will appear here.'
                  : 'Try adjusting your search or fulfillment filter.'}
              </Text>
            </View>
          ) : (
            filteredOrders.map((order) => {
              const grossTotal = Number(
                order.pricing.total ?? (order.pricing.itemsSubtotal + (order.pricing.deliveryFee || 0))
              );
              const platformFee = Number(order.pricing.platformFee || 0);
              const netPayout = Math.max(0, Number((grossTotal - platformFee).toFixed(2)));

              return (
                <View key={order._id} style={styles.orderCard}>
                  <View style={styles.orderTop}>
                    <View>
                      <Text style={styles.orderNum}>{order.orderNumber}</Text>
                      <Text style={styles.customerName}>
                        Buyer: {order.customer?.name || 'Customer'}
                      </Text>
                    </View>
                    <View style={styles.payoutBadge}>
                      <Text style={styles.payoutText}>Payout: ${netPayout.toFixed(2)}</Text>
                    </View>
                  </View>

                  <View style={styles.metaStrip}>
                    {order.fulfillmentType === 'pickup' ? (
                      <Store size={14} color="#084e8a" />
                    ) : (
                      <Truck size={14} color="#084e8a" />
                    )}
                    <Text style={styles.metaText}>
                      {order.fulfillmentType === 'pickup' ? 'Store Pickup' : 'Local Delivery'} •{' '}
                      {order.statusLabel}
                    </Text>
                  </View>

                  {order.fulfillmentType === 'delivery' && order.deliveryAddress?.street ? (
                    <View style={styles.addressBox}>
                      <MapPin size={13} color="#64748b" />
                      <Text style={styles.addressText}>
                        {order.deliveryAddress.street}, {order.deliveryAddress.city}
                      </Text>
                    </View>
                  ) : null}

                  {order.customer?.phone ? (
                    <View style={styles.addressBox}>
                      <Phone size={13} color="#64748b" />
                      <Text style={styles.addressText}>{order.customer.phone}</Text>
                    </View>
                  ) : null}

                  {order.customer?._id ? (
                    <TouchableOpacity
                      style={[styles.addressBox, { backgroundColor: '#eef5fc', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, alignSelf: 'flex-start', marginBottom: 8 }]}
                      onPress={async () => {
                        try {
                          const conv = await chatService.getOrCreateConversation(order.customer._id, {
                            contextType: 'order',
                            contextId: order._id,
                            contextTitle: `Order #${order.orderNumber}`,
                          });
                          router.push(`/chat/${conv._id}` as any);
                        } catch (err: any) {
                          Alert.alert('Chat Unavailable', err?.message || 'Could not start chat.');
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <MessageSquare size={13} color={NexoraColors.primary} />
                      <Text style={[styles.addressText, { color: NexoraColors.primary, fontWeight: '700' }]}>
                        Message {order.customer.name || 'Buyer'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  {order.items.map((item) => (
                    <View key={item._id} style={styles.itemRow}>
                      {item.image ? (
                        <Image source={{ uri: item.image }} style={styles.itemImg} />
                      ) : (
                        <View style={styles.itemImgPlaceholder}>
                          <Package size={16} color="#94a3b8" />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.itemQty}>
                          Qty: {item.quantity} × ${Number(item.price).toFixed(2)}
                        </Text>
                      </View>
                      <Text style={styles.itemSub}>${Number(item.subtotal).toFixed(2)}</Text>
                    </View>
                  ))}

                  {/* Seller Actions */}
                  {activeTab === 'active' && (
                    <View style={styles.actionsRow}>
                      {order.status === 'placed' && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          disabled={updatingId === order._id}
                          onPress={() => handleAdvanceStatus(order, 'processing')}
                        >
                          <Text style={styles.primaryBtnText}>Accept &amp; Prepare Order</Text>
                        </TouchableOpacity>
                      )}

                      {order.status === 'processing' && order.fulfillmentType === 'pickup' && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          disabled={updatingId === order._id}
                          onPress={() => handleAdvanceStatus(order, 'ready_for_pickup')}
                        >
                          <Text style={styles.primaryBtnText}>Mark Ready for Pickup</Text>
                        </TouchableOpacity>
                      )}

                      {order.status === 'processing' && order.fulfillmentType === 'delivery' && (
                        <TouchableOpacity
                          style={styles.primaryBtn}
                          disabled={updatingId === order._id}
                          onPress={() => {
                            setShipModalOrder(order);
                            setTrackingNumber('');
                          }}
                        >
                          <Truck size={15} color="#ffffff" />
                          <Text style={styles.primaryBtnText}>Dispatch / Ship Order</Text>
                        </TouchableOpacity>
                      )}

                      {(order.status === 'placed' || order.status === 'processing') && (
                        <TouchableOpacity
                          style={[styles.primaryBtn, { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca' }]}
                          disabled={updatingId === order._id}
                          onPress={() =>
                            Alert.alert(
                              'Cancel Order',
                              `Cancel order ${order.orderNumber} and notify the buyer?`,
                              [
                                { text: 'Keep Order', style: 'cancel' },
                                {
                                  text: 'Cancel Order',
                                  style: 'destructive',
                                  onPress: () => handleAdvanceStatus(order, 'cancelled'),
                                },
                              ]
                            )
                          }
                        >
                          <X size={15} color="#dc2626" />
                          <Text style={[styles.primaryBtnText, { color: '#dc2626' }]}>Cancel</Text>
                        </TouchableOpacity>
                      )}

                      {(order.status === 'shipped' || order.status === 'ready_for_pickup') && (
                        <TouchableOpacity
                          style={[styles.primaryBtn, { backgroundColor: '#059669' }]}
                          disabled={updatingId === order._id}
                          onPress={() => handleAdvanceStatus(order, 'delivered')}
                        >
                          <CheckCircle2 size={15} color="#ffffff" />
                          <Text style={styles.primaryBtnText}>Mark Delivered / Picked Up</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Shipping / Tracking Modal */}
      <Modal
        visible={Boolean(shipModalOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setShipModalOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Dispatch Order {shipModalOrder?.orderNumber}</Text>
              <TouchableOpacity onPress={() => setShipModalOrder(null)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalLabel}>Carrier / Courier</Text>
            <TextInput
              style={styles.modalInput}
              value={carrier}
              onChangeText={setCarrier}
              placeholder="e.g., Local Courier, UPS, FedEx"
            />
            <Text style={styles.modalLabel}>Tracking Number (Optional)</Text>
            <TextInput
              style={styles.modalInput}
              value={trackingNumber}
              onChangeText={setTrackingNumber}
              placeholder="Enter tracking # if available"
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              disabled={!shipModalOrder || updatingId === shipModalOrder?._id}
              onPress={() => {
                if (!carrier.trim()) {
                  Alert.alert('Carrier Required', 'Please enter the courier or carrier name.');
                  return;
                }
                if (shipModalOrder) {
                  handleAdvanceStatus(shipModalOrder, 'shipped', {
                    trackingNumber: trackingNumber.trim(),
                    carrier: carrier.trim(),
                  });
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Confirm Dispatch</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: NexoraColors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: NexoraColors.midnightDark,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#ffffff' },
  headerSub: { fontSize: 12, color: '#cbd5e1', marginTop: 2 },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: NexoraColors.primary },
  tabText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#ffffff' },
  filterBar: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 8,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0f172a', padding: 0 },
  filterChipsRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterChipActive: { backgroundColor: '#eff6ff', borderColor: '#93c5fd' },
  filterChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  filterChipTextActive: { color: '#084e8a' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: 16, gap: 14 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  emptySub: { fontSize: 13, color: '#64748b', textAlign: 'center', maxWidth: 280 },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.lg || 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
    ...(Shadows.card || {}),
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderNum: { fontSize: 15, fontWeight: '800', color: '#084e8a' },
  customerName: { fontSize: 12, color: '#64748b', marginTop: 2 },
  payoutBadge: {
    backgroundColor: '#ecfdf5',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  payoutText: { fontSize: 12, fontWeight: '800', color: '#059669' },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    padding: 8,
    borderRadius: 8,
  },
  metaText: { fontSize: 12, fontWeight: '700', color: '#0369a1' },
  addressBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addressText: { fontSize: 12, color: '#475569', flex: 1 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemImg: { width: 44, height: 44, borderRadius: 8, backgroundColor: '#f1f5f9' },
  itemImgPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemQty: { fontSize: 11, color: '#64748b' },
  itemSub: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  actionsRow: { marginTop: 4 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: NexoraColors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(4,20,39,0.55)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 34,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  modalLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: '#0f172a',
  },
});
