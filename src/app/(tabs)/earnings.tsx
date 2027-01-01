import React, { useState, useCallback } from 'react';
import { NexoraButton } from '@/components/common/NexoraButton';
import { NexoraColors, Radius, Shadows } from '@/constants/theme';
import {
  ArrowUpRight,
  CheckCircle2,
  Lock,
  Percent,
  Info,
  ShieldCheck,
  CreditCard,
  X,
  Wrench,
  Store,
  Layers,
  ChevronRight,
  Receipt
} from 'lucide-react-native';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  RefreshControl,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EarningsSkeleton } from '@/components/common/NexoraShimmer';
import { useSystemSettings } from '@/context/SystemSettingsContext';
import { useAuth } from '@/context/AuthContext';
import bookingService from '@/services/bookingService';
import orderService from '@/services/orderService';
import stripeConnectService, { StripeOnboardingStatus } from '@/services/stripeConnectService';

export interface SettlementTx {
  id: string;
  title: string;
  customer: string;
  date: string;
  gross: string;
  grossNum: number;
  type: 'service' | 'product';
  status: string;
  payoutMethod: string;
  referenceId: string;
}

export default function EarningsScreen() {
  const insets = useSafeAreaInsets();
  const { settings } = useSystemSettings();
  const { provider } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTx, setSelectedTx] = useState<SettlementTx | null>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [stripeStatus, setStripeStatus] = useState<StripeOnboardingStatus | null>(null);
  const [stripeConnecting, setStripeConnecting] = useState(false);

  const partnerType = provider?.partnerType || 'service_provider';
  const isServiceProvider = partnerType === 'service_provider';
  const isProductSeller = partnerType === 'product_seller';
  const isHybrid = partnerType === 'both' || (!isServiceProvider && !isProductSeller);

  const serviceCommission = settings.serviceCommissionRate ?? 10;
  const productCommission = settings.productCommissionRate ?? 8;
  const holdDays = settings.escrowHoldDays ?? 3;

  const loadEarnings = useCallback(async () => {
    try {
      const [completedBookings, completedOrders, st] = await Promise.all([
        !isProductSeller
          ? bookingService.getProviderBookings('completed').catch(() => [])
          : Promise.resolve([]),
        !isServiceProvider
          ? orderService.getSellerOrders('completed').catch(() => [])
          : Promise.resolve([]),
        stripeConnectService.getStatus().catch(() => null),
      ]);
      setBookings(Array.isArray(completedBookings) ? completedBookings : []);
      setOrders(Array.isArray(completedOrders) ? completedOrders : []);
      if (st) setStripeStatus(st);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isProductSeller, isServiceProvider]);

  React.useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadEarnings();
  }, [loadEarnings]);

  const handleStripePayouts = async () => {
    setStripeConnecting(true);
    try {
      const res = await stripeConnectService.startOnboardingFlow('US');
      if (res.status) setStripeStatus(res.status);
    } catch (err: any) {
      Alert.alert('Stripe Payouts', err?.message || 'Unable to open Stripe Connect.');
    } finally {
      setStripeConnecting(false);
    }
  };

  const transactions: SettlementTx[] = React.useMemo(() => {
    const bTxs: SettlementTx[] = bookings.map((b: any) => {
      const grossNum = Number(b.priceTotal || 0);
      const dt = b.completedAt || b.createdAt;
      return {
        id: b._id,
        title: b.serviceName || 'Completed Service',
        customer: b.customerName || b.customer?.name || 'Customer',
        date: dt ? new Date(dt).toLocaleDateString() : 'Completed',
        gross: `$${grossNum.toFixed(2)}`,
        grossNum,
        type: 'service',
        status: b.paymentStatus || 'pending',
        payoutMethod: stripeStatus?.payoutsEnabled ? 'Stripe Express (Direct Deposit)' : 'Stripe Connect Pending',
        referenceId: `#${b.bookingNumber || b._id?.slice(-6)}`,
      };
    });

    const oTxs: SettlementTx[] = orders.map((o: any) => {
      const grossNum = Number(o.pricing?.total || 0);
      const dt = o.deliveredAt || o.createdAt;
      return {
        id: o._id,
        title: o.items?.map((i: any) => i.name).join(', ') || 'Storefront Order',
        customer: o.customer?.name || 'Buyer',
        date: dt ? new Date(dt).toLocaleDateString() : 'Delivered',
        gross: `$${grossNum.toFixed(2)}`,
        grossNum,
        type: 'product',
        status: o.pricing?.paymentStatus || 'pending',
        payoutMethod: stripeStatus?.payoutsEnabled ? 'Stripe Express (Direct Deposit)' : 'Stripe Connect Pending',
        referenceId: `#${o.orderNumber || o._id?.slice(-6)}`,
      };
    });

    return [...bTxs, ...oTxs];
  }, [bookings, orders, stripeStatus?.payoutsEnabled]);

  const summary = React.useMemo(() => {
    let serviceGross = 0;
    let productGross = 0;
    let totalFees = 0;
    let paidOut = 0;
    let inEscrow = 0;

    transactions.forEach((tx) => {
      const rate = tx.type === 'service' ? serviceCommission : productCommission;
      const fee = (tx.grossNum * rate) / 100;
      const net = Math.max(0, tx.grossNum - fee);
      if (tx.type === 'service') serviceGross += tx.grossNum;
      else productGross += tx.grossNum;
      totalFees += fee;
      if (tx.status === 'paid_out' || tx.status === 'released') paidOut += net;
      else inEscrow += net;
    });

    const netEarnings = Math.max(0, serviceGross + productGross - totalFees);
    return { serviceGross, productGross, totalFees, netEarnings, paidOut, inEscrow };
  }, [transactions, serviceCommission, productCommission]);

  // Helper to compute net and fee for any transaction
  const getTxPricing = (tx: SettlementTx) => {
    const rate = tx.type === 'service' ? serviceCommission : productCommission;
    const feeAmount = (tx.grossNum * rate) / 100;
    const netAmount = tx.grossNum - feeAmount;
    return {
      rate,
      feeFormatted: `-$${feeAmount.toFixed(2)}`,
      netFormatted: `+$${netAmount.toFixed(2)}`,
      grossFormatted: `$${tx.grossNum.toFixed(2)}`,
    };
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 26 }]}>
        <Text style={styles.title}>Earnings & Settlements</Text>
        <Text style={styles.subtitle}>Direct deposits, service payouts & marketplace escrow</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 80 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={NexoraColors.primary}
            colors={[NexoraColors.primary]}
          />
        }
      >
        {loading ? (
          <EarningsSkeleton />
        ) : (
          <>
            {/* Main Balance Card */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceHeader}>
                <Text style={styles.balanceLabel}>Total Net Earnings</Text>
                <View style={styles.escrowPill}>
                  <Lock size={12} color={NexoraColors.statusApproved} />
                  <Text style={styles.escrowPillText}>
                    {stripeStatus?.payoutsEnabled ? 'Payouts Enabled' : 'Stripe Secured'}
                  </Text>
                </View>
              </View>

              <Text style={styles.balanceAmount}>${summary.netEarnings.toFixed(2)}</Text>

              <View style={styles.balanceStatsRow}>
                <View>
                  <Text style={styles.statLabel}>In Escrow ({holdDays}-Day Hold)</Text>
                  <Text style={styles.statVal}>${summary.inEscrow.toFixed(2)}</Text>
                </View>
                <View style={styles.statDivider} />
                <View>
                  <Text style={styles.statLabel}>Released / Paid Out</Text>
                  <Text style={styles.statVal}>${summary.paidOut.toFixed(2)}</Text>
                </View>
              </View>

              <NexoraButton
                title={
                  stripeConnecting
                    ? 'Opening Stripe...'
                    : stripeStatus?.payoutsEnabled
                    ? 'Manage Stripe Express'
                    : 'Connect Stripe for Payouts'
                }
                onPress={handleStripePayouts}
                disabled={stripeConnecting}
                variant="primary"
                leftIcon={<ArrowUpRight size={18} color="#ffffff" />}
                style={styles.payoutBtn}
              />
            </View>

            {/* Platform Commission & Take Rates Card */}
            <View style={styles.commissionCard}>
              <View style={styles.commissionHeader}>
                <View style={styles.commissionIconWrap}>
                  <Percent size={16} color="#084e8a" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.commissionHeaderTitle}>Nexora Platform Commission</Text>
                  <Text style={styles.commissionHeaderSub}>
                    {isServiceProvider
                      ? 'Service Contractor Take Rate Schedule'
                      : isProductSeller
                      ? 'Storefront Merchant Take Rate Schedule'
                      : 'Hybrid Partner Take Rate Schedule'}
                  </Text>
                </View>
                <View style={styles.partnerRoleBadge}>
                  <Text style={styles.partnerRoleBadgeText}>
                    {isServiceProvider ? 'Service Provider' : isProductSeller ? 'Seller' : 'Hybrid Partner'}
                  </Text>
                </View>
              </View>

              {/* Commission Rate Displays */}
              {isHybrid ? (
                <View style={styles.ratePillsRow}>
                  <View style={[styles.ratePillBox, { borderColor: '#bfdbfe', backgroundColor: '#eff6ff' }]}>
                    <View style={styles.ratePillTop}>
                      <Wrench size={14} color="#1d4ed8" />
                      <Text style={[styles.ratePillTag, { color: '#1d4ed8' }]}>SERVICES</Text>
                    </View>
                    <Text style={styles.rateBigText}>{serviceCommission}%</Text>
                    <Text style={styles.ratePillDesc}>Deducted from completed service bookings</Text>
                  </View>

                  <View style={[styles.ratePillBox, { borderColor: '#fed7aa', backgroundColor: '#fff7ed' }]}>
                    <View style={styles.ratePillTop}>
                      <Store size={14} color="#c2410c" />
                      <Text style={[styles.ratePillTag, { color: '#c2410c' }]}>STOREFRONT</Text>
                    </View>
                    <Text style={styles.rateBigText}>{productCommission}%</Text>
                    <Text style={styles.ratePillDesc}>Deducted from physical product orders</Text>
                  </View>
                </View>
              ) : isServiceProvider ? (
                <View style={[styles.singleRateCard, { borderColor: '#bfdbfe', backgroundColor: '#eff6ff' }]}>
                  <View style={styles.singleRateTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Wrench size={16} color="#1d4ed8" />
                      <Text style={[styles.ratePillTag, { color: '#1d4ed8', fontSize: 13 }]}>
                        Service Booking Commission
                      </Text>
                    </View>
                    <Text style={[styles.rateBigText, { fontSize: 24 }]}>{serviceCommission}%</Text>
                  </View>
                  <Text style={styles.singleRateExplanation}>
                    As a verified Service Provider, Nexora charges a {serviceCommission}% platform commission on completed customer bookings. The remaining {(100 - serviceCommission)}% is deposited directly to your linked Stripe account.
                  </Text>
                </View>
              ) : (
                <View style={[styles.singleRateCard, { borderColor: '#fed7aa', backgroundColor: '#fff7ed' }]}>
                  <View style={styles.singleRateTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Store size={16} color="#c2410c" />
                      <Text style={[styles.ratePillTag, { color: '#c2410c', fontSize: 13 }]}>
                        Physical Products Commission
                      </Text>
                    </View>
                    <Text style={[styles.rateBigText, { fontSize: 24 }]}>{productCommission}%</Text>
                  </View>
                  <Text style={styles.singleRateExplanation}>
                    As an approved Retail Seller, Nexora charges an {productCommission}% commission on physical SKU sales. Payouts clear automatically to your bank in {holdDays} days.
                  </Text>
                </View>
              )}

              <View style={styles.commissionFooterInfo}>
                <ShieldCheck size={14} color="#059669" />
                <Text style={styles.commissionFooterText}>
                  Stripe Express direct payouts • Transparent settlement after {holdDays}-day safety hold
                </Text>
              </View>
            </View>

            {/* Breakdown Summary */}
            <View style={styles.breakdownCard}>
              <Text style={styles.breakdownTitle}>Completed Earnings Breakdown</Text>
              {(!isProductSeller || isHybrid) && (
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>Completed Service Dispatches ({bookings.length})</Text>
                  <Text style={styles.breakdownValue}>${summary.serviceGross.toFixed(2)}</Text>
                </View>
              )}
              {(!isServiceProvider || isHybrid) && (
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>Storefront Physical Goods Sales ({orders.length})</Text>
                  <Text style={styles.breakdownValue}>${summary.productGross.toFixed(2)}</Text>
                </View>
              )}
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>
                  {isHybrid
                    ? `Nexora Platform Fee (${serviceCommission}% services / ${productCommission}% goods)`
                    : isServiceProvider
                    ? `Nexora Platform Fee (${serviceCommission}% standard take-rate)`
                    : `Nexora Platform Fee (${productCommission}% standard marketplace cut)`}
                </Text>
                <Text style={[styles.breakdownValue, { color: NexoraColors.accent }]}>
                  -${summary.totalFees.toFixed(2)}
                </Text>
              </View>
              <View style={styles.breakdownTotalRow}>
                <Text style={styles.totalLabel}>Net Partner Earnings</Text>
                <Text style={styles.totalValue}>${summary.netEarnings.toFixed(2)}</Text>
              </View>
            </View>

            {/* Recent Transactions */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.sectionHeading}>Completed Settlements</Text>
              {transactions.length > 0 && (
                <Text style={{ fontSize: 11, color: NexoraColors.textMuted }}>Tap item for breakdown</Text>
              )}
            </View>

            {transactions.length === 0 ? (
              <View style={styles.breakdownCard}>
                <Text style={{ fontSize: 13, color: NexoraColors.textSecondary, textAlign: 'center', paddingVertical: 16 }}>
                  No completed jobs or delivered orders yet. Completed payouts will appear here automatically.
                </Text>
              </View>
            ) : null}

            {transactions.map((tx) => {
              const pricing = getTxPricing(tx);
              return (
                <TouchableOpacity
                  key={tx.id}
                  style={styles.txCard}
                  onPress={() => setSelectedTx(tx)}
                  activeOpacity={0.82}
                >
                  <View style={styles.txLeft}>
                    <View style={styles.txIconBox}>
                      {tx.type === 'service' ? (
                        <Wrench size={16} color={NexoraColors.statusApproved} />
                      ) : (
                        <Store size={16} color="#d97706" />
                      )}
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={styles.txTitle} numberOfLines={1} ellipsizeMode="tail">
                        {tx.title}
                      </Text>
                      <Text style={styles.txMeta} numberOfLines={1}>
                        {tx.customer} • {tx.date}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.txRight}>
                    <Text style={styles.txNet}>{pricing.netFormatted}</Text>
                    <Text style={styles.txGross}>Gross: {pricing.grossFormatted}</Text>
                  </View>
                  <ChevronRight size={14} color="#94a3b8" style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>

      {/* Interactive Settlement Breakdown Modal */}
      <Modal
        visible={!!selectedTx}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedTx(null)}
      >
        <TouchableWithoutFeedback onPress={() => setSelectedTx(null)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderIconWrap}>
                    <Receipt size={20} color="#084e8a" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.modalHeaderTitle}>Settlement Breakdown</Text>
                    <Text style={styles.modalHeaderSub}>Ref #{selectedTx?.referenceId || selectedTx?.id}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.modalCloseBtn}
                    onPress={() => setSelectedTx(null)}
                    activeOpacity={0.7}
                  >
                    <X size={18} color="#64748b" />
                  </TouchableOpacity>
                </View>

                {/* Job / Order Meta */}
                <View style={styles.modalItemBox}>
                  <Text style={styles.modalItemTitle}>{selectedTx?.title}</Text>
                  <Text style={styles.modalItemCustomer}>
                    Client: {selectedTx?.customer} • {selectedTx?.date}
                  </Text>
                  <View style={styles.modalCategoryBadge}>
                    <Text style={styles.modalCategoryBadgeText}>
                      {selectedTx?.type === 'service' ? 'TRADE SERVICE DISPATCH' : 'STOREFRONT RETAIL SKU'}
                    </Text>
                  </View>
                </View>

                {/* Itemized Financial Breakdown */}
                {selectedTx && (() => {
                  const pricing = getTxPricing(selectedTx);
                  return (
                    <View style={styles.modalBreakdownTable}>
                      <View style={styles.modalBreakdownRow}>
                        <Text style={styles.modalBreakdownLabel}>Gross Customer Payment</Text>
                        <Text style={styles.modalBreakdownVal}>{pricing.grossFormatted}</Text>
                      </View>

                      <View style={styles.modalBreakdownRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={styles.modalBreakdownLabel}>
                            Nexora Take Rate ({pricing.rate}%)
                          </Text>
                        </View>
                        <Text style={[styles.modalBreakdownVal, { color: NexoraColors.accent }]}>
                          {pricing.feeFormatted}
                        </Text>
                      </View>

                      <View style={styles.modalDivider} />

                      <View style={styles.modalBreakdownTotalRow}>
                        <Text style={styles.modalTotalLabel}>Net Partner Deposit</Text>
                        <Text style={styles.modalTotalVal}>{pricing.netFormatted}</Text>
                      </View>
                    </View>
                  );
                })()}

                {/* Settlement Details */}
                <View style={styles.modalSettlementDetails}>
                  <View style={styles.modalDetailRow}>
                    <CreditCard size={14} color="#64748b" />
                    <Text style={styles.modalDetailLabel}>Deposit Channel:</Text>
                    <Text style={styles.modalDetailVal}>Stripe Express Account</Text>
                  </View>

                  <View style={styles.modalDetailRow}>
                    <ShieldCheck size={14} color="#059669" />
                    <Text style={styles.modalDetailLabel}>Settlement Clearance:</Text>
                    <Text style={[styles.modalDetailVal, { color: '#059669', fontWeight: '700' }]}>
                      Cleared ({holdDays}-Day Hold Released)
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.modalDoneBtn}
                  onPress={() => setSelectedTx(null)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.modalDoneBtnText}>Close Breakdown</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: NexoraColors.canvas,
  },
  header: {
    backgroundColor: NexoraColors.midnightDark,
    paddingTop: Platform.OS === 'ios' ? 60 : 44,
    paddingBottom: 28,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: '#cbd5e1',
    marginTop: 2,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  balanceCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: NexoraColors.border,
    marginBottom: 20,
    ...Shadows.card,
  },
  balanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  balanceLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: NexoraColors.textSecondary,
  },
  escrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: NexoraColors.statusApprovedBg,
    borderColor: NexoraColors.statusApprovedBorder,
    borderWidth: 1,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: Radius.full,
  },
  escrowPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: NexoraColors.statusApproved,
  },
  balanceAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: NexoraColors.primary,
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  balanceStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 16,
  },
  statLabel: {
    fontSize: 11,
    color: NexoraColors.textMuted,
  },
  statVal: {
    fontSize: 14,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    backgroundColor: NexoraColors.border,
    marginHorizontal: 16,
  },
  payoutBtn: {
    marginTop: 4,
  },
  breakdownCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: NexoraColors.border,
    marginBottom: 20,
    ...Shadows.sm,
  },
  breakdownTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
    marginBottom: 12,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  breakdownLabel: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
  },
  breakdownValue: {
    fontSize: 12,
    fontWeight: '600',
    color: NexoraColors.textPrimary,
  },
  breakdownTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
  },
  totalValue: {
    fontSize: 14,
    fontWeight: '800',
    color: NexoraColors.primary,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
    marginBottom: 12,
  },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: Radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: NexoraColors.border,
    marginBottom: 10,
    ...Shadows.sm,
  },
  txLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  txIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: NexoraColors.statusApprovedBg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  txTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
  },
  txMeta: {
    fontSize: 11,
    color: NexoraColors.textMuted,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  txNet: {
    fontSize: 14,
    fontWeight: '800',
    color: NexoraColors.statusApproved,
  },
  txGross: {
    fontSize: 10,
    color: NexoraColors.textMuted,
    marginTop: 1,
  },
  // Commission Card Styles
  commissionCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
    ...Shadows.sm,
  },
  commissionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  commissionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  commissionHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
  },
  commissionHeaderSub: {
    fontSize: 11,
    color: NexoraColors.textSecondary,
    marginTop: 1,
  },
  partnerRoleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: '#041427',
  },
  partnerRoleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#38bdf8',
    letterSpacing: 0.3,
  },
  ratePillsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  ratePillBox: {
    flex: 1,
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
  },
  ratePillTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  ratePillTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  rateBigText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#041427',
  },
  ratePillDesc: {
    fontSize: 11,
    color: NexoraColors.textSecondary,
    marginTop: 4,
    lineHeight: 14,
  },
  singleRateCard: {
    borderRadius: Radius.md,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  singleRateTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  singleRateExplanation: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
    lineHeight: 17,
  },
  commissionFooterInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  commissionFooterText: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    flex: 1,
  },

  // Settlement Breakdown Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 20, 39, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.xl,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    ...Shadows.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalHeaderIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#f0f9ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: NexoraColors.textPrimary,
  },
  modalHeaderSub: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  modalItemBox: {
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
    marginBottom: 3,
  },
  modalItemCustomer: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
    marginBottom: 8,
  },
  modalCategoryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  modalCategoryBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5,
  },
  modalBreakdownTable: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  modalBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalBreakdownLabel: {
    fontSize: 13,
    color: NexoraColors.textSecondary,
  },
  modalBreakdownVal: {
    fontSize: 13,
    fontWeight: '600',
    color: NexoraColors.textPrimary,
  },
  modalDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 8,
  },
  modalBreakdownTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: NexoraColors.textPrimary,
  },
  modalTotalVal: {
    fontSize: 16,
    fontWeight: '900',
    color: NexoraColors.statusApproved,
  },
  modalSettlementDetails: {
    gap: 8,
    marginBottom: 18,
    paddingHorizontal: 2,
  },
  modalDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalDetailLabel: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
  },
  modalDetailVal: {
    fontSize: 12,
    fontWeight: '600',
    color: NexoraColors.textPrimary,
  },
  modalDoneBtn: {
    backgroundColor: '#041427',
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDoneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
