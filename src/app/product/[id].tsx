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
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Package,
  Tag,
  Boxes,
  Truck,
  Store,
  CheckCircle2,
  AlertCircle,
  Minus,
  Plus,
  Sparkles,
  Share2,
} from 'lucide-react-native';
import { NexoraColors, Radius, Shadows } from '@/constants/theme';
import { productService, Product } from '@/services/productService';
import { ProviderProductDetailSkeleton } from '@/components/common/NexoraShimmer';
import { useSystemSettings } from '@/context/SystemSettingsContext';

const { width } = Dimensions.get('window');

const FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=800&q=80';

export default function ProviderProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings } = useSystemSettings();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchProduct = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const data = await productService.getProductById(id);
        if (isMounted) {
          setProduct(data);
        }
      } catch (err: any) {
        console.warn('Failed to load product details:', err?.message || err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchProduct();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleStockDelta = async (delta: number) => {
    if (!product || isUpdatingStock) return;
    const currentStock = product.stock || 0;
    const newStock = Math.max(0, currentStock + delta);
    if (newStock === currentStock) return;

    try {
      setIsUpdatingStock(true);
      setProduct((prev) => (prev ? { ...prev, stock: newStock } : prev));
      await productService.updateStock(product._id, { delta });
    } catch (err: any) {
      setProduct((prev) => (prev ? { ...prev, stock: currentStock } : prev));
      Alert.alert('Stock Update Failed', err?.message || 'Could not update inventory on server.');
    } finally {
      setIsUpdatingStock(false);
    }
  };

  const handleDelete = () => {
    if (!product) return;
    Alert.alert(
      'Delete Product SKU',
      `Are you sure you want to delete "${product.name}"? This removes the SKU from your catalog and customer store.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await productService.deleteProduct(product._id);
              Alert.alert('Product Deleted', 'Item removed from your inventory.');
              router.back();
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete product.');
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    if (!product) return;
    try {
      await Share.share({
        title: product.name,
        message: `Check out "${product.name}" on Nexora Marketplace for $${Number(product.price).toFixed(2)}!`,
      });
    } catch {
      // Ignore
    }
  };

  if (loading) {
    return <ProviderProductDetailSkeleton />;
  }

  if (!product) {
    return (
      <View style={[styles.errorScreen, { paddingTop: insets.top }]}>
        <AlertCircle size={44} color="#ef4444" />
        <Text style={styles.errorTitle}>Product SKU Not Found</Text>
        <Text style={styles.errorSubtitle}>
          This product inventory record could not be loaded or may have been deleted.
        </Text>
        <TouchableOpacity style={styles.backBtnAction} onPress={() => router.back()}>
          <Text style={styles.backBtnActionText}>Back to Inventory</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const images =
    product.images && product.images.length > 0
      ? product.images.map((img) => (typeof img === 'string' ? img : img.url)).filter(Boolean)
      : [FALLBACK_PRODUCT_IMAGE];

  const categoryName =
    typeof product.category === 'object' && product.category?.name
      ? product.category.name
      : product.categoryName || 'General Product';

  const effectiveThreshold = product.lowStockThreshold || settings.lowStockThreshold || 5;
  const isOutOfStock = (product.stock || 0) <= 0;
  const isLowStock = !isOutOfStock && (product.stock || 0) <= effectiveThreshold;

  const discountPercent =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const fulfillment = product.fulfillment || {};

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Image Slider */}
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

          {/* Floating Top Nav Buttons */}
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

          {/* Carousel Overlay Badges */}
          <View style={styles.carouselOverlayBadges}>
            <View style={styles.conditionPill}>
              <Sparkles size={11} color="#084e8a" style={{ marginRight: 4 }} />
              <Text style={styles.conditionPillText}>
                {(product.condition || 'new').toUpperCase()}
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

        {/* 1. Main Title & Pricing Card */}
        <View style={styles.card}>
          <View style={styles.metaTopRow}>
            <View style={styles.categoryPill}>
              <Text style={styles.categoryPillText}>{categoryName}</Text>
            </View>
            <View style={styles.skuPill}>
              <Tag size={11} color="#64748b" />
              <Text style={styles.skuText}>SKU: {product.sku || 'N/A'}</Text>
            </View>
          </View>

          <Text style={styles.productTitle}>{product.name}</Text>

          {/* Price & Discount Display */}
          <View style={styles.priceContainer}>
            <View style={styles.priceRow}>
              <Text style={styles.priceCurrent}>
                ${Number(product.price).toFixed(2)}
              </Text>
              {product.compareAtPrice && product.compareAtPrice > product.price ? (
                <Text style={styles.priceCompareAt}>
                  ${Number(product.compareAtPrice).toFixed(2)}
                </Text>
              ) : null}
              {discountPercent ? (
                <View style={styles.discountBadge}>
                  <Text style={styles.discountBadgeText}>{discountPercent}% OFF</Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Real-time Stock Stepper Card */}
          <View
            style={[
              styles.stockManagementBox,
              isOutOfStock
                ? styles.stockOutBorder
                : isLowStock
                  ? styles.stockLowBorder
                  : styles.stockInBorder,
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.stockBoxLabel}>AVAILABLE INVENTORY</Text>
              <Text
                style={[
                  styles.stockStatusText,
                  isOutOfStock
                    ? { color: '#b91c1c' }
                    : isLowStock
                      ? { color: '#b45309' }
                      : { color: '#15803d' },
                ]}
              >
                {isOutOfStock
                  ? 'Out of Stock'
                  : isLowStock
                    ? `Low Stock (${product.stock} left)`
                    : `${product.stock} units in stock`}
              </Text>
            </View>

            {/* Quick Stepper */}
            <View style={styles.stepperContainer}>
              <TouchableOpacity
                style={[styles.stepperBtn, product.stock <= 0 && styles.stepperBtnDisabled]}
                onPress={() => handleStockDelta(-1)}
                disabled={product.stock <= 0 || isUpdatingStock}
                activeOpacity={0.8}
              >
                <Minus size={15} color={product.stock <= 0 ? '#cbd5e1' : '#0f172a'} />
              </TouchableOpacity>

              <View style={styles.stepperCountBox}>
                {isUpdatingStock ? (
                  <ActivityIndicator size="small" color={NexoraColors.primary} />
                ) : (
                  <Text style={styles.stepperCountText}>{product.stock}</Text>
                )}
              </View>

              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => handleStockDelta(1)}
                disabled={isUpdatingStock}
                activeOpacity={0.8}
              >
                <Plus size={15} color="#0f172a" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 2. Inventory Metrics */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Inventory Details</Text>

          <View style={styles.metricsGrid}>
            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#e0f2fe' }]}>
                <Boxes size={16} color="#0284c7" />
              </View>
              <Text style={styles.metricItemValue}>{product.stock}</Text>
              <Text style={styles.metricItemLabel}>Stock Units</Text>
            </View>

            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#fef3c7' }]}>
                <AlertCircle size={16} color="#b45309" />
              </View>
              <Text style={styles.metricItemValue}>{effectiveThreshold}</Text>
              <Text style={styles.metricItemLabel}>Low Alert Level</Text>
            </View>

            <View style={styles.metricItem}>
              <View style={[styles.metricIconCircle, { backgroundColor: '#ecfdf5' }]}>
                <Sparkles size={16} color="#059669" />
              </View>
              <Text style={styles.metricItemValue}>
                {(product.condition || 'new').toUpperCase()}
              </Text>
              <Text style={styles.metricItemLabel}>Condition</Text>
            </View>
          </View>
        </View>

        {/* 3. Fulfillment Settings */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Fulfillment & Dispatch Methods</Text>
          <Text style={styles.cardSubheading}>
            Configured pickup and delivery options available to buyers.
          </Text>

          <View style={styles.fulfillmentList}>
            <View style={styles.fulfillmentRow}>
              <View
                style={[
                  styles.fulfillmentIconCircle,
                  fulfillment.pickup !== false
                    ? { backgroundColor: '#ecfdf5' }
                    : { backgroundColor: '#f1f5f9' },
                ]}
              >
                <Store
                  size={16}
                  color={fulfillment.pickup !== false ? '#059669' : '#94a3b8'}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.fulfillmentTitle}>Local In-Store Pickup</Text>
                <Text style={styles.fulfillmentSub}>
                  {fulfillment.pickup !== false
                    ? 'Available for customer walk-in collection'
                    : 'Disabled'}
                </Text>
              </View>
              <CheckCircle2
                size={18}
                color={fulfillment.pickup !== false ? '#059669' : '#cbd5e1'}
              />
            </View>

            <View style={styles.fulfillmentRow}>
              <View
                style={[
                  styles.fulfillmentIconCircle,
                  fulfillment.localDelivery
                    ? { backgroundColor: '#eff6ff' }
                    : { backgroundColor: '#f1f5f9' },
                ]}
              >
                <Truck
                  size={16}
                  color={fulfillment.localDelivery ? '#0284c7' : '#94a3b8'}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.fulfillmentTitle}>Local Pro Delivery</Text>
                <Text style={styles.fulfillmentSub}>
                  {fulfillment.localDelivery
                    ? `Same-day direct dispatch ($${Number(fulfillment.deliveryFee || 0).toFixed(2)})`
                    : 'Not offered for this SKU'}
                </Text>
              </View>
              <CheckCircle2
                size={18}
                color={fulfillment.localDelivery ? '#059669' : '#cbd5e1'}
              />
            </View>

            <View style={styles.fulfillmentRow}>
              <View
                style={[
                  styles.fulfillmentIconCircle,
                  fulfillment.shipping
                    ? { backgroundColor: '#f0fdf4' }
                    : { backgroundColor: '#f1f5f9' },
                ]}
              >
                <Package
                  size={16}
                  color={fulfillment.shipping ? '#15803d' : '#94a3b8'}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.fulfillmentTitle}>Parcel / Freight Shipping</Text>
                <Text style={styles.fulfillmentSub}>
                  {fulfillment.shipping
                    ? 'Tracked regional carrier dispatch'
                    : 'Disabled for this SKU'}
                </Text>
              </View>
              <CheckCircle2
                size={18}
                color={fulfillment.shipping ? '#059669' : '#cbd5e1'}
              />
            </View>
          </View>
        </View>

        {/* 4. Product Description */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Product Description</Text>
          <Text style={styles.descriptionText}>
            {product.description ||
              'No detailed description provided. Edit this SKU to add technical specifications, dimensions, and warranty details.'}
          </Text>
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.bottomBarLeft}>
          <Text style={styles.bottomBarLabel}>Inventory SKU</Text>
          <Text style={styles.bottomBarPrice}>
            ${Number(product.price).toFixed(2)} • {product.stock} units
          </Text>
        </View>

        <TouchableOpacity
          style={styles.editActionBtn}
          onPress={() => {
            Alert.alert(
              'Edit Product Listing',
              'To modify pricing, description, photos, or stock threshold, use the Catalog screen.',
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
          <Text style={styles.editActionBtnText}>Edit Listing</Text>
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
  conditionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    ...Shadows.sm,
  },
  conditionPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#084e8a',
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
  metaTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryPill: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  categoryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#084e8a',
  },
  skuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  skuText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  productTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
    lineHeight: 25,
  },

  // Price
  priceContainer: {
    marginTop: 10,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  priceCurrent: {
    fontSize: 24,
    fontWeight: '900',
    color: NexoraColors.primary,
  },
  priceCompareAt: {
    fontSize: 15,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  discountBadge: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  discountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ef4444',
  },

  // Stock Box
  stockManagementBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: Radius.md,
    borderWidth: 1.5,
    padding: 14,
    marginTop: 14,
  },
  stockInBorder: {
    borderColor: '#bbf7d0',
  },
  stockLowBorder: {
    borderColor: '#fde68a',
  },
  stockOutBorder: {
    borderColor: '#fecaca',
  },
  stockBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  stockStatusText: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },

  // Stepper
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  stepperCountBox: {
    minWidth: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperCountText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },

  // Metrics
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

  // Fulfillment
  fulfillmentList: {
    marginTop: 12,
    gap: 12,
  },
  fulfillmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fulfillmentIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fulfillmentTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  fulfillmentSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },

  // Description
  descriptionText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    marginTop: 10,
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
  bottomBarPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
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
