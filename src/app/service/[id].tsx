import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Dimensions,
  Alert,
  Share,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Wrench,
  Clock,
  DollarSign,
  MapPin,
  AlertCircle,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Layers,
  Sparkles,
  Share2,
} from 'lucide-react-native';
import { NexoraColors, Radius, Shadows } from '@/constants/theme';
import { StatusBadge } from '@/components/common/StatusBadge';
import { providerServiceService, ServiceOffering } from '@/services/providerServiceService';
import { ProviderServiceDetailSkeleton } from '@/components/common/NexoraShimmer';

const { width } = Dimensions.get('window');

const FALLBACK_PHOTO =
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80';

export default function ProviderServiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [service, setService] = useState<ServiceOffering | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchService = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const data = await providerServiceService.getServiceById(id);
        if (isMounted) {
          setService(data);
        }
      } catch (err: any) {
        console.warn('Failed to load service details:', err?.message || err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchService();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleToggleStatus = async () => {
    if (!service || isUpdatingStatus) return;
    const nextStatus = service.status === 'active' ? 'inactive' : 'active';
    const actionLabel = nextStatus === 'active' ? 'Publish / Activate' : 'Pause Listing';

    Alert.alert(
      `${actionLabel} Service`,
      nextStatus === 'active'
        ? 'Make this service offering visible to customers on the marketplace?'
        : 'Temporarily pause this listing? Customers will not be able to book it until you reactivate it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              setIsUpdatingStatus(true);
              const updated = await providerServiceService.updateService(service._id, {
                ...service,
                status: nextStatus,
              } as any);
              setService((prev) => (prev ? { ...prev, status: nextStatus } : updated));
              Alert.alert('Status Updated', `Listing is now ${nextStatus === 'active' ? 'Active' : 'Paused'}.`);
            } catch (err: any) {
              Alert.alert('Update Failed', err?.message || 'Could not update status.');
            } finally {
              setIsUpdatingStatus(false);
            }
          },
        },
      ]
    );
  };

  const handleDelete = () => {
    if (!service) return;
    Alert.alert(
      'Delete Service Listing',
      `Are you sure you want to permanently delete "${service.title}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await providerServiceService.deleteService(service._id);
              Alert.alert('Deleted', 'Service offering has been deleted.');
              router.back();
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete service.');
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    if (!service) return;
    try {
      await Share.share({
        title: service.title,
        message: `Check out my service listing "${service.title}" on Nexora Marketplace!`,
      });
    } catch {
      // Ignore
    }
  };

  if (loading) {
    return <ProviderServiceDetailSkeleton />;
  }

  if (!service) {
    return (
      <View style={[styles.errorScreen, { paddingTop: insets.top }]}>
        <AlertCircle size={44} color="#ef4444" />
        <Text style={styles.errorTitle}>Service Listing Not Found</Text>
        <Text style={styles.errorSubtitle}>
          This service offering could not be loaded or may have been deleted.
        </Text>
        <TouchableOpacity style={styles.backBtnAction} onPress={() => router.back()}>
          <Text style={styles.backBtnActionText}>Go Back to Catalog</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const images =
    service.images && service.images.length > 0
      ? service.images.map((img) => (typeof img === 'string' ? img : img.url)).filter(Boolean)
      : [FALLBACK_PHOTO];

  const categoryName =
    typeof service.category === 'object' && service.category
      ? service.category.name
      : 'Trade Service';

  const priceLabel =
    service.pricingType === 'hourly'
      ? `$${service.price} / hr`
      : service.pricingType === 'custom_quote'
        ? 'Custom Quote'
        : `$${service.price} Fixed`;

  const loc = service.serviceLocation || {};
  const locationString =
    [loc.address, loc.city, loc.state].filter(Boolean).join(', ') || loc.city || 'Austin Metro Area';

  const isActive = service.status === 'active';

  return (
    <View style={styles.container}>
      {/* Scrollable Content */}
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Gallery Slider */}
        <View style={styles.carouselContainer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => {
              const slide = Math.round(e.nativeEvent.contentOffset.x / width);
              setActiveImageIndex(slide);
            }}
            scrollEventThrottle={16}
          >
            {images.map((imgUrl, idx) => (
              <Image
                key={idx}
                source={{ uri: imgUrl }}
                style={styles.carouselImage}
                resizeMode="cover"
              />
            ))}
          </ScrollView>

          {/* Floating Header Buttons */}
          <View style={[styles.floatingHeader, { top: insets.top + 8 }]}>
            <TouchableOpacity
              style={styles.floatingNavBtn}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <ArrowLeft size={20} color="#0f172a" strokeWidth={2.5} />
            </TouchableOpacity>

            <View style={styles.floatingRightBtns}>
              <TouchableOpacity
                style={styles.floatingNavBtn}
                onPress={handleShare}
                activeOpacity={0.8}
              >
                <Share2 size={20} color="#0f172a" strokeWidth={2} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.floatingNavBtn, { backgroundColor: '#fee2e2' }]}
                onPress={handleDelete}
                activeOpacity={0.8}
              >
                <Trash2 size={18} color="#ef4444" strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Overlay Pill on bottom */}
          <View style={styles.carouselOverlayBadges}>
            <View style={styles.categoryPill}>
              <Wrench size={11} color="#ffffff" style={{ marginRight: 4 }} />
              <Text style={styles.categoryPillText} numberOfLines={1}>
                {categoryName.toUpperCase()}
              </Text>
            </View>

            {images.length > 1 && (
              <View style={styles.sliderCounterPill}>
                <Text style={styles.sliderCounterText}>
                  📷 {activeImageIndex + 1}/{images.length}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* 1. Main Title & Status Card */}
        <View style={styles.card}>
          <View style={styles.metaRow}>
            <View style={styles.statusWrap}>
              <StatusBadge status={service.status} />
            </View>
            <TouchableOpacity
              style={[
                styles.quickToggleBtn,
                isActive ? styles.quickToggleBtnActive : styles.quickToggleBtnPaused,
              ]}
              onPress={handleToggleStatus}
              activeOpacity={0.8}
              disabled={isUpdatingStatus}
            >
              {isActive ? (
                <>
                  <PauseCircle size={14} color="#b45309" />
                  <Text style={styles.quickToggleBtnPausedText}>Pause</Text>
                </>
              ) : (
                <>
                  <PlayCircle size={14} color="#059669" />
                  <Text style={styles.quickToggleBtnActiveText}>Publish</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.serviceTitle}>{service.title}</Text>

          {service.subcategory ? (
            <View style={styles.subcategoryRow}>
              <Layers size={13} color="#084e8a" />
              <Text style={styles.subcategoryText}>
                {service.subcategory}
              </Text>
            </View>
          ) : null}

          {/* Pricing Highlight Box */}
          <View style={styles.pricingBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pricingLabel}>OFFERING RATE</Text>
              <Text style={styles.pricingValue}>{priceLabel}</Text>
            </View>
            <View style={styles.pricingTypePill}>
              <DollarSign size={13} color="#084e8a" />
              <Text style={styles.pricingTypeText}>
                {service.pricingType === 'hourly'
                  ? 'Hourly Billed'
                  : service.pricingType === 'custom_quote'
                    ? 'Custom Quote'
                    : 'Fixed Price'}
              </Text>
            </View>
          </View>
        </View>

        {/* 2. Key Operational Metrics Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Operational Specifications</Text>

          <View style={styles.metricsGrid}>
            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#e0f2fe' }]}>
                <Clock size={16} color="#0284c7" />
              </View>
              <Text style={styles.metricItemValue}>
                {service.duration ? `${service.duration} mins` : '60 mins'}
              </Text>
              <Text style={styles.metricItemLabel}>Est. Duration</Text>
            </View>

            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#ecfdf5' }]}>
                <CheckCircle2 size={16} color="#059669" />
              </View>
              <Text style={styles.metricItemValue}>
                {service.bookingsCount || 0}
              </Text>
              <Text style={styles.metricItemLabel}>Completed Jobs</Text>
            </View>

            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#fef3c7' }]}>
                <Sparkles size={16} color="#b45309" />
              </View>
              <Text style={styles.metricItemValue}>
                {service.ratings?.count && service.ratings.count > 0
                  ? `${Number(service.ratings.average || 0).toFixed(1)} ★`
                  : 'New'}
              </Text>
              <Text style={styles.metricItemLabel}>Quality Rating</Text>
            </View>
          </View>
        </View>

        {/* 3. Scope of Work / Description */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Scope of Work & Details</Text>
          <Text style={styles.descriptionText}>
            {service.description ||
              'No detailed description provided. Edit this listing to add project specifications, tooling requirements, and homeowner expectations.'}
          </Text>

          {/* Service Packages if present */}
          {service.packages && service.packages.length > 0 && (
            <View style={styles.packagesSection}>
              <Text style={styles.subheading}>Service Packages ({service.packages.length})</Text>
              {service.packages.map((pkg, idx) => (
                <View key={pkg._id || idx} style={styles.packageCard}>
                  <View style={styles.packageHeaderRow}>
                    <Text style={styles.packageName}>{pkg.name}</Text>
                    <Text style={styles.packagePrice}>${pkg.price}</Text>
                  </View>
                  {pkg.description ? (
                    <Text style={styles.packageDesc}>{pkg.description}</Text>
                  ) : null}
                  {pkg.features && pkg.features.length > 0 && (
                    <View style={styles.packageFeaturesList}>
                      {pkg.features.map((feat, fIdx) => (
                        <View key={fIdx} style={styles.featureRow}>
                          <CheckCircle2 size={12} color="#059669" />
                          <Text style={styles.featureText}>{feat}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 4. Service Coverage & Dispatch Zone */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Service Coverage & Radius</Text>
          <Text style={styles.cardSubheading}>
            Geographic parameters used by customer marketplace dispatch.
          </Text>

          <View style={styles.coverageRow}>
            <View style={styles.coverageIconCircle}>
              <MapPin size={18} color={NexoraColors.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.coverageTitle}>{locationString}</Text>
              <Text style={styles.coverageSub}>
                Dispatches within {loc.serviceRadiusMiles || 25} miles of base location
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.bottomBarLeft}>
          <Text style={styles.bottomBarLabel}>Listing Status</Text>
          <Text style={[styles.bottomBarStatus, isActive ? { color: '#059669' } : { color: '#b45309' }]}>
            {isActive ? '● Live on Marketplace' : '○ Paused / Inactive'}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.editActionBtn}
          onPress={() => {
            Alert.alert(
              'Edit Service Offering',
              'To modify pricing, description, photos, or service radius, use the Catalog management screen.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Open Catalog',
                  onPress: () => router.push('/(tabs)/catalog' as any),
                },
              ]
            );
          }}
          activeOpacity={0.8}
        >
          <Pencil size={15} color="#ffffff" style={{ marginRight: 6 }} />
          <Text style={styles.editActionBtnText}>Edit Service</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollContent: {
    paddingBottom: 30,
  },

  // Carousel
  carouselContainer: {
    width: '100%',
    height: Math.min(width * 0.78, 310),
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  carouselImage: {
    width,
    height: '100%',
  },
  floatingHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 10,
  },
  floatingNavBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.card,
  },
  floatingRightBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  carouselOverlayBadges: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 10,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(8, 78, 138, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    maxWidth: width * 0.62,
  },
  categoryPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  sliderCounterPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  sliderCounterText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },

  // Standard Card
  card: {
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...Shadows.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  statusWrap: {
    flexDirection: 'row',
  },
  quickToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    gap: 4,
  },
  quickToggleBtnActive: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  quickToggleBtnPaused: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  quickToggleBtnActiveText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  quickToggleBtnPausedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309',
  },
  serviceTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
    lineHeight: 25,
  },
  subcategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  subcategoryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#084e8a',
  },

  // Pricing Box
  pricingBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginTop: 14,
  },
  pricingLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  pricingValue: {
    fontSize: 22,
    fontWeight: '900',
    color: NexoraColors.primary,
    marginTop: 2,
  },
  pricingTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  pricingTypeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#084e8a',
  },

  // Operational Metrics
  cardHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  cardSubheading: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3,
    lineHeight: 18,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  metricItem: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  metricIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  metricItemValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  metricItemLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },

  // Description
  descriptionText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    marginTop: 10,
  },
  subheading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 8,
  },
  packagesSection: {
    marginTop: 8,
  },
  packageCard: {
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    marginBottom: 8,
  },
  packageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  packageName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  packagePrice: {
    fontSize: 15,
    fontWeight: '800',
    color: NexoraColors.primary,
  },
  packageDesc: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    lineHeight: 17,
  },
  packageFeaturesList: {
    marginTop: 6,
    gap: 4,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  featureText: {
    fontSize: 11,
    color: '#334155',
  },

  // Coverage
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  coverageIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  coverageTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  coverageSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },

  // Bottom Sticky Bar
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadows.card,
  },
  bottomBarLeft: {
    flex: 1,
  },
  bottomBarLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bottomBarStatus: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  editActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: NexoraColors.primary,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: Radius.md,
    ...Shadows.sm,
  },
  editActionBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },

  // Error Screen
  errorScreen: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 12,
  },
  errorSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  backBtnAction: {
    marginTop: 20,
    backgroundColor: NexoraColors.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  backBtnActionText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
