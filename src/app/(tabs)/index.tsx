import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  Platform,
  RefreshControl,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import {
  MapPin,
  Clock,
  Phone,
  MessageSquare,
  Check,
  X,
  Radio,
  Star,
  DollarSign,
  Briefcase,
  ChevronRight,
  ShieldCheck,
  CalendarCheck,
  Navigation,
  CheckCircle2,
  Car,
  FileText,
  AlertCircle,
  PlusCircle,
  Package,
  Bell
} from 'lucide-react-native';
import { Linking } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/services/api';
import { NexoraColors, Radius, Shadows } from '@/constants/theme';
import { NexoraLogo } from '@/components/common/NexoraLogo';
import { StatusBadge } from '@/components/common/StatusBadge';
import { CategoryIcon } from '@/components/common/CategoryIcon';
import { JobCardSkeleton } from '@/components/common/NexoraShimmer';
import { providerBookingService, ProviderJob } from '@/services/bookingService';
import { chatService } from '@/services/chatService';
import quoteService, { ProviderQuoteRequest } from '@/services/quoteService';
import stripeConnectService from '@/services/stripeConnectService';
import { useSystemSettings } from '@/context/SystemSettingsContext';
import notificationService from '@/services/notificationService';

export default function DispatchesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { provider, isOnline, toggleOnlineStatus } = useAuth();
  const { settings } = useSystemSettings();
  const [loading, setLoading] = useState(true);
  const [activeJobs, setActiveJobs] = useState<ProviderJob[]>([]);
  const [completedToday, setCompletedToday] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [stripeOnboarded, setStripeOnboarded] = useState<boolean | null>(null);
  const [overtimeJob, setOvertimeJob] = useState<ProviderJob | null>(null);
  const [extraHoursInput, setExtraHoursInput] = useState<number>(1);
  const [overtimeNote, setOvertimeNote] = useState('');
  const [submittingOvertime, setSubmittingOvertime] = useState(false);
  const [jobFilter, setJobFilter] = useState<'all' | 'urgent' | 'confirmed' | 'in_progress' | 'quotes'>('all');
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [quotes, setQuotes] = useState<ProviderQuoteRequest[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<ProviderQuoteRequest | null>(null);
  const [quotePriceInput, setQuotePriceInput] = useState('');
  const [quoteDurationInput, setQuoteDurationInput] = useState('2-3 hours');
  const [quoteNotesInput, setQuoteNotesInput] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const filteredJobs = React.useMemo(() => {
    if (jobFilter === 'all') return activeJobs;
    if (jobFilter === 'urgent') return activeJobs.filter((j) => j.urgency === 'high');
    if (jobFilter === 'confirmed') return activeJobs.filter((j) => j.status === 'confirmed');
    return activeJobs.filter((j) => ['dispatched', 'en_route', 'on_site'].includes(j.status));
  }, [activeJobs, jobFilter]);

  const serviceCommission = settings.serviceCommissionRate || 10;

  const fetchJobs = useCallback(async () => {
    try {
      const [jobs, stripeStatus, quoteRes] = await Promise.all([
        providerBookingService.getProviderBookings('active').catch(() => []),
        stripeConnectService.getStatus().catch(() => null),
        quoteService.getProviderQuotes(1, 20).catch(() => ({ quotes: [] })),
      ]);
      if (jobs && jobs.length > 0) {
        setActiveJobs(jobs);
      }
      if (stripeStatus) {
        setStripeOnboarded(stripeStatus.onboarded);
      }
      setQuotes(quoteRes.quotes || []);
    } catch (err) {
      console.warn('Failed to load dispatches:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchJobs();
      notificationService.getUnreadCount().then(setUnreadNotifs).catch(() => {});
    }, [fetchJobs])
  );

  React.useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Real-time Socket.IO listener for overtime approvals/declines
  React.useEffect(() => {
    let socket: Socket | null = null;
    let isMounted = true;

    const connectSocket = async () => {
      try {
        const token = await AsyncStorage.getItem('nexora_provider_token');
        if (!token || !isMounted) return;
        const socketUrl = API_BASE_URL.replace(/\/api\/?$/, '');
        socket = io(socketUrl, {
          auth: { token },
          transports: ['websocket', 'polling'],
        });

        socket.on('booking:overtime_paid', (data: any) => {
          Alert.alert(
            'Overtime Approved & Paid!',
            `Customer approved +${data?.charge?.hours} hr(s) ($${Number(data?.charge?.baseAmount || 0).toFixed(2)}) for ${data?.bookingNumber}. It has been added to your payout.`
          );
          fetchJobs();
        });

        socket.on('booking:overtime_declined', (data: any) => {
          Alert.alert(
            'Overtime Request Declined',
            `Customer declined the +${data?.charge?.hours} hr(s) request for ${data?.bookingNumber}.`
          );
          fetchJobs();
        });

        socket.on('notification:new', () => {
          if (isMounted) setUnreadNotifs((c) => c + 1);
        });
      } catch {
        // Ignore socket connection errors
      }
    };

    connectSocket();
    return () => {
      isMounted = false;
      if (socket) socket.disconnect();
    };
  }, [fetchJobs]);

  const handleSubmitOvertime = async () => {
    if (!overtimeJob) return;
    setSubmittingOvertime(true);
    try {
      await providerBookingService.requestOvertimeHours(
        overtimeJob._id,
        extraHoursInput,
        overtimeNote
      );
      Alert.alert(
        'Request Sent',
        `Customer has been notified in real time to approve +${extraHoursInput} extra hr(s).`
      );
      setOvertimeJob(null);
      setOvertimeNote('');
      setExtraHoursInput(1);
      await fetchJobs();
    } catch (err: any) {
      Alert.alert('Request Failed', err?.message || 'Unable to send overtime request.');
    } finally {
      setSubmittingOvertime(false);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchJobs();
    setRefreshing(false);
  }, [fetchJobs]);

  const handleAcceptJob = async (job: ProviderJob) => {
    const jobId = job._id || job.id || '';
    setActiveJobs((prev) =>
      prev.map((j) =>
        (j._id === jobId || j.id === jobId)
          ? { ...j, status: 'dispatched', statusLabel: 'Dispatched & Scheduled' }
          : j
      )
    );
    try {
      await providerBookingService.updateJobStatus(jobId, 'dispatched');
    } catch {
      // Local optimistic update kept
    }
    Alert.alert(
      'Dispatch Accepted!',
      'Customer has been notified. You can start your route whenever ready.'
    );
  };

  const handleStartRoute = async (job: ProviderJob) => {
    const jobId = job._id || job.id || '';
    setActiveJobs((prev) =>
      prev.map((j) =>
        (j._id === jobId || j.id === jobId)
          ? { ...j, status: 'en_route', statusLabel: 'En Route to Location' }
          : j
      )
    );
    try {
      await providerBookingService.updateJobStatus(jobId, 'en_route');
    } catch {
      // Local optimistic update kept
    }
    Alert.alert(
      'En Route! 🚗',
      'Live arrival ETA has been shared with the customer.'
    );
  };

  const handleArrivedOnSite = async (job: ProviderJob) => {
    const jobId = job._id || job.id || '';
    setActiveJobs((prev) =>
      prev.map((j) =>
        (j._id === jobId || j.id === jobId)
          ? { ...j, status: 'on_site', statusLabel: 'Technician On-Site' }
          : j
      )
    );
    try {
      await providerBookingService.updateJobStatus(jobId, 'on_site');
    } catch {
      // Local optimistic update kept
    }
    Alert.alert(
      'Arrived On-Site 📍',
      'Technician marked as on-site. Perform inspection and execute trade service.'
    );
  };

  const handleCompleteJob = async (job: ProviderJob) => {
    const jobId = job._id || job.id || '';
    const num = parseFloat(String(job.priceEstimate).replace(/[^0-9.]/g, ''));
    const net = !isNaN(num) && num > 0 ? (num * ((100 - serviceCommission) / 100)).toFixed(2) : null;
    Alert.alert(
      'Complete Service Job',
      `Confirm completion for booking #${job.bookingNumber || jobId}?\n\nGross Customer Total: ${job.priceEstimate}\nNexora Platform Fee: ${serviceCommission}%\nEstimated Net Payout: ${net ? '$' + net : 'calculating...'} via Stripe.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm & Settle',
          onPress: async () => {
            setActiveJobs((prev) => prev.filter((j) => j._id !== jobId && j.id !== jobId));
            setCompletedToday((c) => c + 1);
            try {
              await providerBookingService.updateJobStatus(jobId, 'completed');
            } catch {
              // Local optimistic update kept
            }
            Alert.alert(
              'Job Completed! 🎉',
              `Payment confirmed. Net payout of ${net ? '$' + net : 'funds'} will clear to your linked Stripe account in ${settings.escrowHoldDays || 3} days.`
            );
          },
        },
      ]
    );
  };

  const handleDeclineJob = (jobId: string) => {
    setActiveJobs((prev) => prev.filter((j) => j._id !== jobId && j.id !== jobId));
  };

  const handleCallCustomer = (phone?: string, name?: string) => {
    if (!phone) {
      Alert.alert('Customer Contact', 'Phone number not provided.');
      return;
    }
    Alert.alert('Call Customer', `Dial ${name || 'customer'} at ${phone}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Call Now', onPress: () => Linking.openURL(`tel:${phone.replace(/\D/g, '')}`) },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 20 }]}>
        <View style={styles.headerTop}>
          <NexoraLogo size="sm" showText={false} />
          <View style={styles.providerMeta}>
            <Text style={styles.businessName} numberOfLines={1}>
              {provider?.businessName || 'Vance Precision Plumbing LLC'}
            </Text>
            <View style={styles.tradeBadgeRow}>
              <StatusBadge status={provider?.status || 'approved'} showIcon={false} />
              <Text style={styles.cityText}>• {provider?.serviceArea?.city || 'Austin'}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.notifBellBtn}
            onPress={() => router.push('/(tabs)/notifications' as any)}
            activeOpacity={0.8}
          >
            <Bell size={19} color="#ffffff" />
            {unreadNotifs > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadNotifs > 99 ? '99+' : unreadNotifs}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Online / Offline Availability Switch */}
        <View
          style={[
            styles.availabilityCard,
            isOnline ? styles.availabilityCardOnline : styles.availabilityCardOffline,
          ]}
        >
          <View style={styles.availabilityLeft}>
            <View
              style={[
                styles.pulseIndicator,
                isOnline ? styles.pulseOnline : styles.pulseOffline,
              ]}
            >
              <Radio size={16} color={isOnline ? '#ffffff' : NexoraColors.textMuted} />
            </View>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text
                style={[
                  styles.availabilityTitle,
                  isOnline && { color: NexoraColors.statusApproved },
                ]}
                numberOfLines={1}
              >
                {isOnline ? 'Online • Accepting Dispatches' : 'Offline • Invisible in Catalog'}
              </Text>
              <Text style={styles.availabilitySub} numberOfLines={2}>
                {isOnline
                  ? 'Ready for incoming customer trade requests within 25 mi'
                  : 'Toggle ON to appear in live local marketplace searches'}
              </Text>
            </View>
          </View>

          <Switch
            value={isOnline}
            onValueChange={() => {
              toggleOnlineStatus();
            }}
            trackColor={{ false: '#cbd5e1', true: NexoraColors.statusApproved }}
            thumbColor="#ffffff"
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 95 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={NexoraColors.primary}
            colors={[NexoraColors.primary]}
          />
        }
      >
        {/* Stripe Payouts Required Banner */}
        {stripeOnboarded === false && (
          <TouchableOpacity
            style={styles.stripeNoticeBanner}
            onPress={() => router.push('/(tabs)/profile')}
            activeOpacity={0.85}
          >
            <View style={styles.stripeNoticeLeft}>
              <AlertCircle size={20} color="#d97706" />
              <View style={{ flex: 1 }}>
                <Text style={styles.stripeNoticeTitle}>Stripe Payout Setup Required</Text>
                <Text style={styles.stripeNoticeSubtitle}>
                  Customers cannot book your services until your direct deposit account is connected.
                </Text>
              </View>
            </View>
            <View style={styles.stripeNoticeAction}>
              <Text style={styles.stripeNoticeActionText}>Set Up</Text>
              <ChevronRight size={14} color="#b45309" />
            </View>
          </TouchableOpacity>
        )}

        {/* KPI Summary Cards */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: NexoraColors.primaryLight }]}>
              <DollarSign size={18} color={NexoraColors.primary} />
            </View>
            <Text style={styles.kpiValue}>$380.00</Text>
            <Text style={styles.kpiLabel}>Today's Payout</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: '#ecfdf5' }]}>
              <CalendarCheck size={18} color="#10b981" />
            </View>
            <Text style={styles.kpiValue}>{activeJobs.length + completedToday}</Text>
            <Text style={styles.kpiLabel}>Total Bookings</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={[styles.kpiIconBox, { backgroundColor: '#fffbeb' }]}>
              <Star size={18} color="#f59e0b" fill="#f59e0b" />
            </View>
            <Text style={styles.kpiValue}>
              {provider?.reviewsCount && provider.reviewsCount > 0 && provider?.rating
                ? Number(provider.rating).toFixed(1)
                : 'New'}
            </Text>
            <Text style={styles.kpiLabel}>Quality Score</Text>
          </View>
        </View>

        {/* Product Orders Shortcut (For Sellers & Hybrid Partners) */}
        {provider?.partnerType !== 'service_provider' && (
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ffffff',
              borderRadius: Radius.md,
              padding: 14,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: '#bfdbfe',
              ...(Shadows.card || {}),
            }}
            onPress={() => router.push('/(tabs)/orders' as any)}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: '#eff6ff',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Package size={18} color={NexoraColors.primary} />
              </View>
              <View>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#0f172a' }}>
                  Product Orders &amp; Fulfillment
                </Text>
                <Text style={{ fontSize: 11, color: NexoraColors.textSecondary }}>
                  Manage customer purchases, pickups &amp; shipping
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={NexoraColors.primary} />
          </TouchableOpacity>
        )}

        {/* Live Incoming Dispatch Radar */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Incoming Dispatch Requests</Text>
            <View style={styles.requestCountBadge}>
              <Text style={styles.requestCountText}>{filteredJobs.length}</Text>
            </View>
          </View>
          <Text style={styles.sectionSubtitle}>
            Matched with your verified trade specialties
          </Text>

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, marginTop: 10 }}
          >
            {[
              { key: 'all', label: `All (${activeJobs.length})` },
              { key: 'quotes', label: `Quotes (${quotes.length})` },
              { key: 'urgent', label: 'Urgent' },
              { key: 'confirmed', label: 'New Requests' },
              { key: 'in_progress', label: 'In Progress' },
            ].map((f) => (
              <TouchableOpacity
                key={f.key}
                style={{
                  paddingVertical: 6,
                  paddingHorizontal: 12,
                  borderRadius: 999,
                  backgroundColor: jobFilter === f.key ? NexoraColors.primary : '#ffffff',
                  borderWidth: 1,
                  borderColor: jobFilter === f.key ? NexoraColors.primary : '#e2e8f0',
                }}
                onPress={() => setJobFilter(f.key as any)}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: jobFilter === f.key ? '#ffffff' : '#475569',
                  }}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {loading ? (
          <View>
            <JobCardSkeleton />
            <JobCardSkeleton />
          </View>
        ) : jobFilter === 'quotes' ? (
          quotes.length === 0 ? (
            <View style={{ backgroundColor: '#ffffff', borderRadius: 16, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>No Quote Requests Yet</Text>
              <Text style={{ fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 6 }}>
                Custom quote requests from customers will appear here.
              </Text>
            </View>
          ) : (
            quotes.map((q) => (
              <View key={q._id} style={[styles.jobCard, { gap: 8 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: NexoraColors.primary }}>{q.quoteNumber}</Text>
                  <View style={{ backgroundColor: q.status === 'requested' ? '#fef3c7' : q.status === 'quoted' ? '#e0f2fe' : '#dcfce7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: q.status === 'requested' ? '#b45309' : q.status === 'quoted' ? '#0284c7' : '#166534' }}>
                      {q.status.toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>{q.service?.title || 'Custom Quote'}</Text>
                <Text style={{ fontSize: 12.5, color: '#64748b' }}>
                  Customer: {q.customer?.name || 'Customer'} • Preferred: {q.preferredDate}
                </Text>
                <Text style={{ fontSize: 13, color: '#334155', lineHeight: 18 }}>{q.description}</Text>
                {q.quotedPrice > 0 && (
                  <Text style={{ fontSize: 13, fontWeight: '700', color: NexoraColors.primary }}>
                    Your Quote: ${Number(q.quotedPrice).toFixed(2)} {q.estimatedDuration ? `(${q.estimatedDuration})` : ''}
                  </Text>
                )}
                {['requested', 'quoted'].includes(q.status) && (
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 10, borderRadius: 10, alignItems: 'center' }}
                      onPress={async () => {
                        try {
                          await quoteService.respondToQuote(q._id, { action: 'decline' });
                          await fetchJobs();
                        } catch (err: any) {
                          Alert.alert('Error', err?.message || 'Could not decline quote.');
                        }
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#475569' }}>Decline</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ flex: 2, backgroundColor: NexoraColors.primary, paddingVertical: 10, borderRadius: 10, alignItems: 'center' }}
                      onPress={() => {
                        setSelectedQuote(q);
                        setQuotePriceInput(q.quotedPrice > 0 ? String(q.quotedPrice) : '');
                        setQuoteDurationInput(q.estimatedDuration || '2-3 hours');
                        setQuoteNotesInput(q.providerNotes || '');
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#ffffff' }}>
                        {q.status === 'quoted' ? 'Update Quote' : 'Send Custom Quote'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )
        ) : filteredJobs.length === 0 ? (
          <View style={styles.emptyState}>
            <Briefcase size={36} color={NexoraColors.textMuted} />
            <Text style={styles.emptyTitle}>
              {activeJobs.length === 0 ? 'All caught up!' : 'No matching dispatches'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {activeJobs.length === 0
                ? 'Keep your availability toggle ON to receive automated customer dispatches.'
                : 'Try switching the filter chip above to view other dispatches.'}
            </Text>
          </View>
        ) : (
          filteredJobs.map((job) => {
            const jobId = job._id || job.id || '';
            const isConfirmed = job.status === 'confirmed' || (job.status as string) === 'pending_acceptance';
            const isDispatched = job.status === 'dispatched';
            const isEnRoute = job.status === 'en_route';
            const isOnSite = job.status === 'on_site';

            return (
              <View key={jobId} style={styles.jobCard}>
                <View style={styles.jobTop}>
                  <View style={styles.jobTradeBox}>
                    <CategoryIcon name="Droplet" size={16} color={NexoraColors.primary} />
                  </View>
                  <View style={styles.jobHeaderMeta}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.jobCustomer}>{job.customerName}</Text>
                      {job.customerPhone && (
                        <TouchableOpacity
                          onPress={() => handleCallCustomer(job.customerPhone, job.customerName)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Phone size={13} color={NexoraColors.primary} />
                        </TouchableOpacity>
                      )}
                      {job.customerId && (
                        <TouchableOpacity
                          onPress={async () => {
                            try {
                              const conv = await chatService.getOrCreateConversation(job.customerId!, {
                                contextType: 'booking',
                                contextId: job._id,
                                contextTitle: `${job.bookingNumber} • ${job.serviceName}`,
                              });
                              router.push(`/chat/${conv._id}` as any);
                            } catch (err: any) {
                              Alert.alert('Chat Unavailable', err?.message || 'Could not open chat.');
                            }
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <MessageSquare size={13} color={NexoraColors.primary} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <Text style={styles.jobTradeTag}>{job.trade}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.jobPrice}>{job.priceEstimate}</Text>
                    {(() => {
                      const num = parseFloat(String(job.priceEstimate).replace(/[^0-9.]/g, ''));
                      if (!isNaN(num) && num > 0) {
                        const net = num * ((100 - serviceCommission) / 100);
                        return (
                          <Text style={styles.jobNetPayout}>
                            Net: ${net.toFixed(2)} ({serviceCommission}% fee)
                          </Text>
                        );
                      }
                      return null;
                    })()}
                    <View
                      style={[
                        styles.jobStatusPill,
                        isConfirmed && styles.statusPillConfirmed,
                        isDispatched && styles.statusPillDispatched,
                        isEnRoute && styles.statusPillEnRoute,
                        isOnSite && styles.statusPillOnSite,
                      ]}
                    >
                      <Text
                        style={[
                          styles.jobStatusPillText,
                          isConfirmed && styles.statusTextConfirmed,
                          isDispatched && styles.statusTextDispatched,
                          isEnRoute && styles.statusTextEnRoute,
                          isOnSite && styles.statusTextOnSite,
                        ]}
                      >
                        {job.status === 'confirmed'
                          ? 'NEW REQUEST'
                          : job.status === 'dispatched'
                            ? 'DISPATCHED'
                            : job.status === 'en_route'
                              ? 'EN ROUTE'
                              : job.status === 'on_site'
                                ? 'ON-SITE'
                                : 'ACTIVE'}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.jobServiceName}>{job.serviceName}</Text>

                <View style={styles.jobDetails}>
                  <View style={styles.detailRow}>
                    <MapPin size={14} color={NexoraColors.textSecondary} />
                    <Text style={styles.detailText}>{job.customerAddress}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Clock size={14} color={NexoraColors.textSecondary} />
                    <Text style={styles.detailText}>
                      {job.timeSlot} • {job.distance || '2.5 mi'}
                    </Text>
                  </View>
                  {job.notes ? (
                    <View style={styles.detailRow}>
                      <FileText size={14} color="#0369a1" />
                      <Text style={[styles.detailText, { color: '#0369a1', fontStyle: 'italic' }]}>
                        "{job.notes}"
                      </Text>
                    </View>
                  ) : null}

                  {/* Overtime / Extra Hours Badges */}
                  {Array.isArray(job.extraCharges) && job.extraCharges.length > 0 && (
                    <View style={{ marginTop: 6, gap: 4 }}>
                      {job.extraCharges.map((chg) => (
                        <View
                          key={chg._id}
                          style={[
                            styles.overtimePill,
                            chg.status === 'paid'
                              ? styles.overtimePillPaid
                              : chg.status === 'declined'
                              ? styles.overtimePillDeclined
                              : styles.overtimePillPending,
                          ]}
                        >
                          <Clock
                            size={12}
                            color={
                              chg.status === 'paid'
                                ? '#059669'
                                : chg.status === 'declined'
                                ? '#dc2626'
                                : '#d97706'
                            }
                          />
                          <Text
                            style={[
                              styles.overtimePillText,
                              {
                                color:
                                  chg.status === 'paid'
                                    ? '#065f46'
                                    : chg.status === 'declined'
                                    ? '#991b1b'
                                    : '#92400e',
                              },
                            ]}
                          >
                            +{chg.hours} hr(s) (${Number(chg.baseAmount).toFixed(2)}) •{' '}
                            {chg.status === 'paid'
                              ? 'Approved & Paid'
                              : chg.status === 'declined'
                              ? 'Declined by Customer'
                              : 'Awaiting Customer Approval'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Stage-Based Action Buttons */}
                <View style={styles.jobActions}>
                  {isConfirmed && (
                    <>
                      <TouchableOpacity
                        style={styles.declineBtn}
                        onPress={() => handleDeclineJob(jobId)}
                        activeOpacity={0.7}
                      >
                        <X size={16} color={NexoraColors.textSecondary} />
                        <Text style={styles.declineBtnText}>Decline</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.acceptBtn}
                        onPress={() => handleAcceptJob(job)}
                        activeOpacity={0.8}
                      >
                        <Check size={16} color="#ffffff" />
                        <Text style={styles.acceptBtnText}>Accept Dispatch</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {isDispatched && (
                    <>
                      <TouchableOpacity
                        style={styles.declineBtn}
                        onPress={() => handleDeclineJob(jobId)}
                        activeOpacity={0.7}
                      >
                        <X size={16} color={NexoraColors.textSecondary} />
                        <Text style={styles.declineBtnText}>Cancel</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.enRouteBtn}
                        onPress={() => handleStartRoute(job)}
                        activeOpacity={0.85}
                      >
                        <Car size={16} color="#ffffff" />
                        <Text style={styles.actionBtnText}>Start Route (En Route)</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {isEnRoute && (
                    <TouchableOpacity
                      style={styles.onSiteBtn}
                      onPress={() => handleArrivedOnSite(job)}
                      activeOpacity={0.85}
                    >
                      <MapPin size={16} color="#ffffff" />
                      <Text style={styles.actionBtnText}>Mark Arrived (On-Site)</Text>
                    </TouchableOpacity>
                  )}

                  {isOnSite && (
                    <View style={{ flex: 1, gap: 8 }}>
                      {job.pricingType === 'hourly' &&
                        !(job.extraCharges || []).some((c) => c.status === 'pending') && (
                          <TouchableOpacity
                            style={styles.overtimeBtn}
                            onPress={() => {
                              setOvertimeJob(job);
                              setExtraHoursInput(1);
                              setOvertimeNote('');
                            }}
                            activeOpacity={0.8}
                          >
                            <PlusCircle size={16} color={NexoraColors.primary} />
                            <Text style={styles.overtimeBtnText}>
                              Log Extra Hours (${Number(job.hourlyRate || 0).toFixed(0)}/hr)
                            </Text>
                          </TouchableOpacity>
                        )}
                      <TouchableOpacity
                        style={styles.completeBtn}
                        onPress={() => handleCompleteJob(job)}
                        activeOpacity={0.85}
                      >
                        <CheckCircle2 size={16} color="#ffffff" />
                        <Text style={styles.actionBtnText}>Complete Job & Collect Payment</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Log Extra Hours Modal */}
      <Modal
        visible={Boolean(overtimeJob)}
        transparent
        animationType="slide"
        onRequestClose={() => setOvertimeJob(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Extra Hours</Text>
              <TouchableOpacity onPress={() => setOvertimeJob(null)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {overtimeJob?.serviceName} • ${Number(overtimeJob?.hourlyRate || 0).toFixed(2)}/hr
            </Text>

            <Text style={styles.modalLabel}>Select Additional Hours</Text>
            <View style={styles.hourChipsRow}>
              {[0.5, 1, 1.5, 2, 3].map((hr) => (
                <TouchableOpacity
                  key={hr}
                  style={[
                    styles.hourChip,
                    extraHoursInput === hr && styles.hourChipActive,
                  ]}
                  onPress={() => setExtraHoursInput(hr)}
                >
                  <Text
                    style={[
                      styles.hourChipText,
                      extraHoursInput === hr && styles.hourChipTextActive,
                    ]}
                  >
                    +{hr} hr
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalLabel}>Work Note for Customer (Optional)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g., Additional pipe replacement required..."
              placeholderTextColor="#94a3b8"
              value={overtimeNote}
              onChangeText={setOvertimeNote}
              multiline
            />

            <View style={styles.payoutPreviewBox}>
              <Text style={styles.payoutPreviewLabel}>Your Extra Payout:</Text>
              <Text style={styles.payoutPreviewVal}>
                +${(Number(overtimeJob?.hourlyRate || 0) * extraHoursInput).toFixed(2)}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              disabled={submittingOvertime}
              onPress={handleSubmitOvertime}
            >
              {submittingOvertime ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.modalSubmitBtnText}>
                  Send Approval Request to Customer
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Send Custom Quote Modal */}
      <Modal
        visible={Boolean(selectedQuote)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedQuote(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send Custom Quote</Text>
              <TouchableOpacity onPress={() => setSelectedQuote(null)}>
                <X size={22} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>{selectedQuote?.service?.title}</Text>

            <Text style={styles.modalLabel}>Quoted Price ($ USD)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 250"
              keyboardType="numeric"
              value={quotePriceInput}
              onChangeText={setQuotePriceInput}
            />

            <Text style={styles.modalLabel}>Estimated Duration</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 2-3 hours"
              value={quoteDurationInput}
              onChangeText={setQuoteDurationInput}
            />

            <Text style={styles.modalLabel}>Scope / Notes for Customer</Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 70, textAlignVertical: 'top' }]}
              placeholder="Materials included, arrival notes..."
              multiline
              value={quoteNotesInput}
              onChangeText={setQuoteNotesInput}
            />

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              disabled={submittingQuote}
              onPress={async () => {
                if (!selectedQuote) return;
                const price = Number(quotePriceInput);
                if (!Number.isFinite(price) || price <= 0) {
                  Alert.alert('Invalid Price', 'Please enter a valid price greater than $0.');
                  return;
                }
                setSubmittingQuote(true);
                try {
                  await quoteService.respondToQuote(selectedQuote._id, {
                    action: 'quote',
                    quotedPrice: price,
                    estimatedDuration: quoteDurationInput.trim(),
                    providerNotes: quoteNotesInput.trim(),
                  });
                  setSelectedQuote(null);
                  await fetchJobs();
                  Alert.alert('Quote Sent!', 'The customer has been notified and can now accept & pay.');
                } catch (err: any) {
                  Alert.alert('Error', err?.message || 'Could not send quote.');
                } finally {
                  setSubmittingQuote(false);
                }
              }}
            >
              {submittingQuote ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.modalSubmitBtnText}>Send Quote to Customer</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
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
    paddingBottom: 26,
    paddingHorizontal: 16,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  notifBellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#030e1c',
  },
  notifBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
  },
  providerMeta: {
    flex: 1,
  },
  businessName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  tradeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  cityText: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '500',
  },
  availabilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: Radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  availabilityCardOnline: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  availabilityCardOffline: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  availabilityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 10,
  },
  pulseIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseOnline: {
    backgroundColor: NexoraColors.statusApproved,
  },
  pulseOffline: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  availabilityTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  availabilitySub: {
    fontSize: 11,
    color: '#cbd5e1',
    lineHeight: 14,
    marginTop: 2,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: NexoraColors.border,
    ...Shadows.sm,
  },
  kpiIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiValue: {
    fontSize: 17,
    fontWeight: '800',
    color: NexoraColors.textPrimary,
  },
  kpiLabel: {
    fontSize: 11,
    color: NexoraColors.textMuted,
    marginTop: 2,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: NexoraColors.textPrimary,
    letterSpacing: -0.3,
  },
  requestCountBadge: {
    backgroundColor: NexoraColors.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  requestCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: NexoraColors.textMuted,
    marginTop: 2,
  },
  jobCard: {
    backgroundColor: '#ffffff',
    borderRadius: Radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: NexoraColors.border,
    marginBottom: 14,
    ...Shadows.card,
  },
  jobTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  jobTradeBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: NexoraColors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  jobHeaderMeta: {
    flex: 1,
  },
  jobCustomer: {
    fontSize: 14,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
  },
  jobTradeTag: {
    fontSize: 11,
    color: NexoraColors.textMuted,
    marginTop: 1,
  },
  jobPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: NexoraColors.primary,
  },
  jobNetPayout: {
    fontSize: 10,
    fontWeight: '700',
    color: NexoraColors.statusApproved,
    marginTop: 1,
    marginBottom: 2,
  },
  jobServiceName: {
    fontSize: 14,
    fontWeight: '600',
    color: NexoraColors.textPrimary,
    lineHeight: 18,
    marginBottom: 10,
  },
  jobDetails: {
    gap: 6,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: Radius.sm,
    marginBottom: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 12,
    color: NexoraColors.textSecondary,
    flex: 1,
  },
  jobActions: {
    flexDirection: 'row',
    gap: 10,
  },
  declineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: Radius.md,
  },
  declineBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: NexoraColors.textSecondary,
  },
  acceptBtn: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    backgroundColor: NexoraColors.primary,
    borderRadius: Radius.md,
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  enRouteBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    backgroundColor: '#0284c7',
    borderRadius: Radius.md,
    ...Shadows.sm,
  },
  onSiteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    backgroundColor: '#d97706',
    borderRadius: Radius.md,
    ...Shadows.sm,
  },
  completeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    backgroundColor: '#059669',
    borderRadius: Radius.md,
    ...Shadows.sm,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  jobStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
    backgroundColor: '#f1f5f9',
  },
  statusPillConfirmed: {
    backgroundColor: '#e0f2fe',
  },
  statusPillDispatched: {
    backgroundColor: '#ede9fe',
  },
  statusPillEnRoute: {
    backgroundColor: '#fef3c7',
  },
  statusPillOnSite: {
    backgroundColor: '#dcfce7',
  },
  jobStatusPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  statusTextConfirmed: {
    color: '#0369a1',
  },
  statusTextDispatched: {
    color: '#7c3aed',
  },
  statusTextEnRoute: {
    color: '#b45309',
  },
  statusTextOnSite: {
    color: '#15803d',
  },
  emptyState: {
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: NexoraColors.border,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: NexoraColors.textPrimary,
    marginTop: 12,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: NexoraColors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  stripeNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 16,
    gap: 10,
  },
  stripeNoticeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  stripeNoticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400e',
    marginBottom: 2,
  },
  stripeNoticeSubtitle: {
    fontSize: 11,
    color: '#78350f',
    lineHeight: 15,
  },
  stripeNoticeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#fef3c7',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: Radius.sm,
  },
  stripeNoticeActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
  },
  overtimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  overtimePillPending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  overtimePillPaid: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  overtimePillDeclined: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  overtimePillText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  overtimeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radius.md,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  overtimeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: NexoraColors.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 20, 39, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    paddingBottom: 34,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  hourChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hourChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  hourChipActive: {
    backgroundColor: NexoraColors.primary,
    borderColor: NexoraColors.primary,
  },
  hourChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  hourChipTextActive: {
    color: '#ffffff',
  },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    color: '#0f172a',
    minHeight: 70,
    textAlignVertical: 'top',
  },
  payoutPreviewBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  payoutPreviewLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065f46',
  },
  payoutPreviewVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#059669',
  },
  modalSubmitBtn: {
    backgroundColor: NexoraColors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  modalSubmitBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
