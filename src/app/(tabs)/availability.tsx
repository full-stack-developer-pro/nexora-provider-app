import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar, Clock, Plus, X, Check } from 'lucide-react-native';
import { NexoraColors } from '@/constants/theme';
import availabilityService, {
  DayKey,
  ProviderAvailability,
} from '@/services/availabilityService';
import { ListRowSkeleton } from '@/components/common/NexoraShimmer';

const DAYS: Array<{ key: DayKey; label: string }> = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

const formatHour = (h: number) => {
  const period = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${period}`;
};

export default function ProviderAvailabilityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [availability, setAvailability] = useState<ProviderAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newBlockedDate, setNewBlockedDate] = useState('');

  const loadAvailability = useCallback(async () => {
    try {
      const data = await availabilityService.getMyAvailability();
      if (data) setAvailability(data);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not load availability schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAvailability();
    }, [loadAvailability])
  );

  const toggleDay = (day: DayKey) => {
    if (!availability) return;
    setAvailability({
      ...availability,
      weeklySchedule: {
        ...availability.weeklySchedule,
        [day]: {
          ...availability.weeklySchedule[day],
          enabled: !availability.weeklySchedule[day].enabled,
        },
      },
    });
  };

  const adjustHour = (day: DayKey, field: 'startHour' | 'endHour', delta: number) => {
    if (!availability) return;
    const current = availability.weeklySchedule[day];
    const nextVal = current[field] + delta;
    if (field === 'startHour') {
      if (nextVal < 6 || nextVal >= current.endHour) return;
    } else {
      if (nextVal > 22 || nextVal <= current.startHour) return;
    }
    setAvailability({
      ...availability,
      weeklySchedule: {
        ...availability.weeklySchedule,
        [day]: {
          ...current,
          [field]: nextVal,
        },
      },
    });
  };

  const addBlockedDate = () => {
    if (!availability) return;
    const trimmed = newBlockedDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      Alert.alert('Invalid Date Format', 'Please enter a date as YYYY-MM-DD (e.g., 2026-12-25).');
      return;
    }
    if (availability.blockedDates.includes(trimmed)) {
      setNewBlockedDate('');
      return;
    }
    setAvailability({
      ...availability,
      blockedDates: [...availability.blockedDates, trimmed].sort(),
    });
    setNewBlockedDate('');
  };

  const removeBlockedDate = (dateStr: string) => {
    if (!availability) return;
    setAvailability({
      ...availability,
      blockedDates: availability.blockedDates.filter((d) => d !== dateStr),
    });
  };

  const handleSave = async () => {
    if (!availability) return;
    setSaving(true);
    try {
      const updated = await availabilityService.updateMyAvailability(availability);
      setAvailability(updated);
      Alert.alert('Schedule Saved', 'Your working hours and blocked dates have been updated.');
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save availability.');
    } finally {
      setSaving(false);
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
            <Text style={styles.headerTitle}>Working Hours &amp; Availability</Text>
            <Text style={styles.headerSubtitle}>
              Control when customers can book your services
            </Text>
          </View>
        </View>
      </View>

      {loading || !availability ? (
        <View style={{ padding: 16, gap: 12 }}>
          {[1, 2, 3, 4].map((k) => (
            <ListRowSkeleton key={k} />
          ))}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>WEEKLY SCHEDULE</Text>
          <View style={styles.card}>
            {DAYS.map(({ key, label }, index) => {
              const cfg = availability.weeklySchedule[key];
              return (
                <View
                  key={key}
                  style={[styles.dayRow, index < DAYS.length - 1 && styles.dayRowBorder]}
                >
                  <View style={styles.dayTopRow}>
                    <Text style={styles.dayLabel}>{label}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 12, color: cfg.enabled ? '#059669' : '#94a3b8', fontWeight: '700' }}>
                        {cfg.enabled ? 'Open' : 'Day Off'}
                      </Text>
                      <Switch
                        value={cfg.enabled}
                        onValueChange={() => toggleDay(key)}
                        trackColor={{ false: '#cbd5e1', true: '#93c5fd' }}
                        thumbColor={cfg.enabled ? NexoraColors.primary : '#f8fafc'}
                      />
                    </View>
                  </View>

                  {cfg.enabled && (
                    <View style={styles.hoursRow}>
                      <View style={styles.hourControl}>
                        <Text style={styles.hourLabel}>Start</Text>
                        <View style={styles.stepper}>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => adjustHour(key, 'startHour', -1)}
                          >
                            <Text style={styles.stepBtnText}>-</Text>
                          </TouchableOpacity>
                          <Text style={styles.hourValue}>{formatHour(cfg.startHour)}</Text>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => adjustHour(key, 'startHour', 1)}
                          >
                            <Text style={styles.stepBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View style={styles.hourControl}>
                        <Text style={styles.hourLabel}>End</Text>
                        <View style={styles.stepper}>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => adjustHour(key, 'endHour', -1)}
                          >
                            <Text style={styles.stepBtnText}>-</Text>
                          </TouchableOpacity>
                          <Text style={styles.hourValue}>{formatHour(cfg.endHour)}</Text>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() => adjustHour(key, 'endHour', 1)}
                          >
                            <Text style={styles.stepBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>BLOCKED DATES (TIME OFF)</Text>
          <View style={styles.card}>
            <View style={styles.addDateRow}>
              <Calendar size={18} color="#64748b" />
              <TextInput
                style={styles.dateInput}
                value={newBlockedDate}
                onChangeText={setNewBlockedDate}
                placeholder="YYYY-MM-DD (e.g. 2026-12-25)"
                placeholderTextColor="#94a3b8"
              />
              <TouchableOpacity style={styles.addBtn} onPress={addBlockedDate}>
                <Plus size={16} color="#ffffff" />
                <Text style={styles.addBtnText}>Block</Text>
              </TouchableOpacity>
            </View>

            {availability.blockedDates.length === 0 ? (
              <Text style={styles.emptyBlocked}>No blocked dates configured.</Text>
            ) : (
              <View style={styles.blockedChips}>
                {availability.blockedDates.map((d) => (
                  <View key={d} style={styles.blockedChip}>
                    <Clock size={12} color="#b91c1c" />
                    <Text style={styles.blockedChipText}>{d}</Text>
                    <TouchableOpacity onPress={() => removeBlockedDate(d)}>
                      <X size={14} color="#b91c1c" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, saving && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Check size={18} color="#ffffff" />
                <Text style={styles.saveBtnText}>Save Availability Schedule</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    backgroundColor: NexoraColors.midnightDark,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center' },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: '#ffffff' },
  headerSubtitle: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  scrollContent: { padding: 16, paddingBottom: 110 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 8,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  dayRow: { paddingVertical: 10 },
  dayRowBorder: { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  dayTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayLabel: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  hoursRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  hourControl: { flex: 1 },
  hourLabel: { fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  hourValue: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  addDateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: NexoraColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  emptyBlocked: { fontSize: 12, color: '#94a3b8', marginTop: 10 },
  blockedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  blockedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  blockedChipText: { fontSize: 12, fontWeight: '700', color: '#b91c1c' },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: NexoraColors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 6,
  },
  saveBtnText: { fontSize: 15, fontWeight: '800', color: '#ffffff' },
});
