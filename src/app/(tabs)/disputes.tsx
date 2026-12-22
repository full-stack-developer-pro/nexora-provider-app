import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  AlertTriangle,
  Wrench,
  Package,
  MessageSquare,
  CheckCircle2,
  X,
} from 'lucide-react-native';
import { NexoraColors } from '@/constants/theme';
import disputeService, { PartnerDispute } from '@/services/disputeService';
import { ListRowSkeleton } from '@/components/common/NexoraShimmer';

const STATUS_BADGE: Record<string, { bg: string; color: string; label: string }> = {
  open: { bg: '#fef3c7', color: '#b45309', label: 'Action Needed' },
  under_review: { bg: '#e0f2fe', color: '#0369a1', label: 'Under Review' },
  provider_responded: { bg: '#ede9fe', color: '#6d28d9', label: 'Response Sent' },
  resolved_refunded: { bg: '#dcfce7', color: '#166534', label: 'Refunded' },
  resolved_rejected: { bg: '#fee2e2', color: '#991b1b', label: 'Resolved (Declined)' },
  closed: { bg: '#f1f5f9', color: '#475569', label: 'Closed' },
};

const REASON_LABELS: Record<string, string> = {
  service_not_completed: 'Service Not Completed',
  poor_quality: 'Poor Quality',
  item_not_received: 'Item Not Received',
  damaged_or_defective: 'Damaged / Defective',
  wrong_item: 'Wrong Item Delivered',
  overcharged: 'Overcharged',
  no_show: 'Provider No-Show',
  other: 'Other Issue',
};

const formatDateLabel = (iso?: string) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function PartnerDisputesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [disputes, setDisputes] = useState<PartnerDispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedDispute, setSelectedDispute] = useState<PartnerDispute | null>(null);
  const [responseMessage, setResponseMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDisputes = useCallback(async () => {
    try {
      const res = await disputeService.getPartnerDisputes(1, 30);
      setDisputes(Array.isArray(res?.disputes) ? res.disputes : []);
    } catch (err) {
      console.warn('Failed to load partner disputes:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchDisputes();
    }, [fetchDisputes])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDisputes();
    setRefreshing(false);
  };

  const handleSendResponse = async () => {
    if (!selectedDispute) return;
    if (!responseMessage.trim()) {
      Alert.alert('Message Required', 'Please enter your response for the customer and admin.');
      return;
    }
    setSubmitting(true);
    try {
      await disputeService.respondToDispute(selectedDispute._id, responseMessage.trim());
      Alert.alert('Response Sent', 'Your response has been submitted for admin review.');
      setSelectedDispute(null);
      setResponseMessage('');
      fetchDisputes();
    } catch (err: any) {
      Alert.alert('Submission Failed', err?.message || 'Could not submit response.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 12 }]}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
            activeOpacity={0.8}
          >
            <ArrowLeft size={20} color="#ffffff" />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.headerTitle}>Disputes &amp; Refunds</Text>
            <Text style={styles.headerSubtitle}>
              {disputes.length} dispute{disputes.length === 1 ? '' : 's'}
            </Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.listContent}>
          {[1, 2, 3].map((k) => (
            <ListRowSkeleton key={k} />
          ))}
        </View>
      ) : (
        <FlatList
          data={disputes}
          keyExtractor={(item) => item._id}
          contentContainerStyle={disputes.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={NexoraColors.primary}
            />
          }
          renderItem={({ item }) => {
            const isBooking = item.targetType === 'booking';
            const badge = STATUS_BADGE[item.status] || STATUS_BADGE.open;
            const canRespond = ['open', 'under_review'].includes(item.status);
            return (
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.leftBadges}>
                    <Text style={styles.disputeNum}>{item.disputeNumber}</Text>
                    <View
                      style={[
                        styles.typeBadge,
                        { backgroundColor: isBooking ? '#e0f2fe' : '#ecfdf5' },
                      ]}
                    >
                      {isBooking ? (
                        <Wrench size={11} color="#0284c7" />
                      ) : (
                        <Package size={11} color="#059669" />
                      )}
                      <Text
                        style={[
                          styles.typeText,
                          { color: isBooking ? '#0284c7' : '#059669' },
                        ]}
                      >
                        #{item.referenceNumber}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusText, { color: badge.color }]}>
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <Text style={styles.reasonTitle}>
                  {REASON_LABELS[item.reason] || item.reason}
                </Text>
                <Text style={styles.customerMeta}>
                  Customer: {item.customer?.name || 'Customer'} • Requested: $
                  {Number(item.requestedAmount || 0).toFixed(2)}
                </Text>
                <Text style={styles.descText}>{item.description}</Text>

                {item.partnerResponse?.message ? (
                  <View style={styles.responseBox}>
                    <Text style={styles.responseTitle}>Your Response</Text>
                    <Text style={styles.responseBody}>{item.partnerResponse.message}</Text>
                  </View>
                ) : null}

                {item.status === 'resolved_refunded' && (
                  <View style={[styles.resolutionBox, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}>
                    <AlertTriangle size={15} color="#dc2626" />
                    <Text style={[styles.resolutionTitle, { color: '#991b1b' }]}>
                      Admin Approved Refund: ${Number(item.approvedRefundAmount || 0).toFixed(2)}
                    </Text>
                  </View>
                )}

                {item.status === 'resolved_rejected' && (
                  <View style={[styles.resolutionBox, { backgroundColor: '#ecfdf5', borderColor: '#bbf7d0' }]}>
                    <CheckCircle2 size={15} color="#16a34a" />
                    <Text style={[styles.resolutionTitle, { color: '#166534' }]}>
                      Resolved in Your Favor (Dispute Declined)
                    </Text>
                  </View>
                )}

                <View style={styles.footerRow}>
                  <Text style={styles.dateText}>{formatDateLabel(item.createdAt)}</Text>
                  {canRespond && (
                    <TouchableOpacity
                      style={styles.respondBtn}
                      onPress={() => {
                        setSelectedDispute(item);
                        setResponseMessage('');
                      }}
                    >
                      <MessageSquare size={14} color="#ffffff" />
                      <Text style={styles.respondBtnText}>Submit Response</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <CheckCircle2 size={36} color="#16a34a" />
              <Text style={styles.emptyTitle}>No Disputes</Text>
              <Text style={styles.emptySub}>
                You have no open or past customer disputes.
              </Text>
            </View>
          }
        />
      )}

      <Modal
        visible={Boolean(selectedDispute)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDispute(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  Respond to {selectedDispute?.disputeNumber}
                </Text>
                <Text style={styles.modalSub}>
                  #{selectedDispute?.referenceNumber} • Requested $
                  {Number(selectedDispute?.requestedAmount || 0).toFixed(2)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedDispute(null)} disabled={submitting}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.textArea}
              value={responseMessage}
              onChangeText={setResponseMessage}
              multiline
              numberOfLines={5}
              textAlignVertical="top"
              placeholder="Provide your explanation or proof of completion/delivery for the admin review..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setSelectedDispute(null)}
                disabled={submitting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                onPress={handleSendResponse}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Send Response</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    backgroundColor: NexoraColors.midnightDark,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#ffffff',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  listContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 100,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  leftBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  disputeNum: {
    fontSize: 13,
    fontWeight: '800',
    color: NexoraColors.primary,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  typeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  reasonTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  customerMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 6,
  },
  descText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  responseBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#f5f3ff',
    borderWidth: 1,
    borderColor: '#ddd6fe',
  },
  responseTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5b21b6',
    marginBottom: 2,
  },
  responseBody: {
    fontSize: 12,
    color: '#3b0764',
  },
  resolutionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  resolutionTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  dateText: {
    fontSize: 12,
    color: '#94a3b8',
  },
  respondBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: NexoraColors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  respondBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1e293b',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 12,
    minHeight: 110,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  submitBtn: {
    flex: 1.5,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: NexoraColors.primary,
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
