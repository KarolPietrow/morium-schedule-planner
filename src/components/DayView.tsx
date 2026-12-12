import React, {useState} from 'react';
import {View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Modal, type LayoutChangeEvent} from 'react-native';
import { useSchedule } from '@/context/ScheduleContext';
import type { SavedClass } from '@/types';
import { useRouter, useTheme, type Theme } from "expo-router";
import { dateForDay, DAY_NAMES, formatDate, occursOn } from '@/utils/dates';
import { timeline, timeToMinutes } from '@/utils/timeline';
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets, initialWindowMetrics } from 'react-native-safe-area-context';
import FreeDay from "@/components/FreeDay";
import EmptyPlan from "@/components/EmptyPlan";

interface DayViewProps {
    dayID: number; // Dzień tygodnia
}

const HOUR_HEIGHT = 80; // Ile pikseli zajmuje jedna godzina na ekranie
const PIXELS_PER_MINUTE = HOUR_HEIGHT / 60;

const formatGapDuration = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}min okienka`;
    if (h > 0) return `${h}h okienka`;
    return `${m}min okienka`;
};

interface ClassCardProps {
    cls: SavedClass;
    colors: Theme['colors'];
    column: number;
    columns: number;
    topPosition: number;
    classHeight: number;
    onPress: () => void;
}

const CARD_PADDING_VERTICAL = 19;

function ClassCard({ cls, colors, column, columns, topPosition, classHeight, onPress }: ClassCardProps) {
    const [contentHeight, setContentHeight] = useState(Infinity);
    const [rowHeights, setRowHeights] = useState<Record<string, number>>({});

    const startMins = timeToMinutes(cls.startTime);
    const endMins = timeToMinutes(cls.endTime);
    const durationMins = endMins - startMins;
    const isShortClass = durationMins <= 55;


    const setRowHeight = (key: string) => (e: LayoutChangeEvent) => {
        const h = e.nativeEvent.layout.height;
        setRowHeights(prev => (prev[key] === h ? prev : { ...prev, [key]: h }));
    };

    const usable = contentHeight - CARD_PADDING_VERTICAL;

    const hSubject  = rowHeights.subject   ?? 0;
    const hTime     = rowHeights.time      ?? 0;
    const hLecturer = rowHeights.lecturer  ?? 0;
    const hPills    = rowHeights.pills     ?? 0;

    let cumulative = hSubject;
    const showTime     = cumulative + hTime     <= usable; if (showTime)     cumulative += hTime;
    const showLecturer = showTime && cumulative + hLecturer <= usable; if (showLecturer) cumulative += hLecturer;
    const showPills    = showLecturer && cumulative + hPills <= usable;

    return (
        <TouchableOpacity
            activeOpacity={0.8}
            style={[
                styles.classCard,
                {
                    left: `${column * 100 / columns}%`,
                    width: `${100 / columns}%`,
                    top: topPosition,
                    height: classHeight,
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.1,
                    shadowRadius: 2,
                    elevation: 2,
                }
            ]}
            onPress={onPress}
        >
            <View style={styles.cardIndicator} />
            <View
                style={[styles.cardContent, durationMins <= 30 && { paddingVertical: 0 }]}
                onLayout={e => setContentHeight(e.nativeEvent.layout.height)}
            >
                <Text
                    style={[styles.classSubject, { color: colors.text }]}
                    numberOfLines={isShortClass ? 1 : 2}
                    onLayout={setRowHeight('subject')}
                >
                    {cls.subject}
                </Text>


                <View style={styles.detailsRow} onLayout={setRowHeight('time')}>
                    <View style={styles.iconText}>
                        <Ionicons name="time-outline" size={15} color={String(colors.text)} style={styles.icon} />
                        <Text style={[styles.infoText, { color: colors.text }]}>
                            {cls.startTime} - {cls.endTime}
                        </Text>
                    </View>
                    <View style={[styles.iconText, { flexShrink: 1, paddingLeft: 8 }]}>
                        <Ionicons name="location-outline" size={15} color={String(colors.text)} style={styles.icon} />
                        <Text style={[styles.infoText, { color: colors.text }]} numberOfLines={1}>
                            {cls.room}
                        </Text>
                    </View>
                </View>

                {showLecturer && (
                    <View style={styles.detailsRow} onLayout={setRowHeight('lecturer')}>
                        <View style={[styles.iconText, { flexShrink: 1 }]}>
                            <Ionicons name="person-outline" size={15} color={String(colors.text)} style={styles.icon} />
                            <Text style={[styles.infoText, { color: colors.text }]} numberOfLines={1}>
                                {cls.lecturer}
                            </Text>
                        </View>
                    </View>
                )}

                {showPills && (
                    <View style={styles.pillsRow} onLayout={setRowHeight('pills')}>
                        <View style={[styles.pill, { backgroundColor: 'rgba(79, 70, 229, 0.1)' }]}>
                            <Text style={styles.typePillText}>{cls.type}</Text>
                        </View>
                        {cls.group && (
                            <View style={[styles.pill, { backgroundColor: 'rgba(100, 116, 139, 0.15)' }]}>
                                <Text style={[styles.groupPillText, { color: colors.text }]}>Gr. {cls.group}</Text>
                            </View>
                        )}
                    </View>
                )}
            </View>
        </TouchableOpacity>
    );
}

interface ClassDetailsModalProps {
    cls: SavedClass | null;
    visible: boolean;
    onClose: () => void;
    colors: Theme['colors'];
}

function ClassDetailsModal({ cls, visible, onClose, colors }: ClassDetailsModalProps) {
    if (!cls) return null;

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={onClose}
        >
            <TouchableOpacity
                style={styles.modalOverlay}
                activeOpacity={1}
                onPress={onClose}
            >
                <TouchableOpacity activeOpacity={1} style={{ maxHeight: '85%', width: '100%', maxWidth: 350 }}>
                    <View
                        style={[
                            styles.expandedCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                            }
                        ]}
                    >
                        <ScrollView contentContainerStyle={styles.expandedCardContent}>
                            <Text style={[styles.expandedTitle, { color: colors.text }]}>{cls.subject}</Text>

                            <View style={styles.expandedRow}>
                                <Ionicons name="time" size={20} color="#4F46E5" />
                                <Text style={[styles.expandedText, { color: colors.text }]}>{cls.startTime} - {cls.endTime}</Text>
                            </View>

                            <View style={styles.expandedRow}>
                                <Ionicons name="location" size={20} color="#4F46E5" />
                                <Text style={[styles.expandedText, { color: colors.text }]}>{cls.room}</Text>
                            </View>

                            <View style={styles.expandedRow}>
                                <Ionicons name="person" size={20} color="#4F46E5" />
                                <Text style={[styles.expandedText, { color: colors.text }]}>{cls.lecturer}</Text>
                            </View>

                            <View style={styles.expandedRow}>
                                <Ionicons name="school" size={20} color="#4F46E5" />
                                <Text style={[styles.expandedText, { color: colors.text }]}>{cls.type}</Text>
                            </View>

                            {cls.group && (
                                <View style={styles.expandedRow}>
                                    <Ionicons name="people" size={20} color="#4F46E5" />
                                    <Text style={[styles.expandedText, { color: colors.text }]}>Gr. {cls.group}</Text>
                                </View>
                            )}
                            {cls.note && <Text style={{ color: colors.text, lineHeight: 20 }}>{cls.note}</Text>}
                        </ScrollView>
                    </View>
                </TouchableOpacity>
            </TouchableOpacity>
        </Modal>
    );
}


export default function DayView({ dayID }: DayViewProps) {
    const { visibleClasses, isLoading, isRefreshing, refreshSchedule, now, weekStart, setWeekStart } = useSchedule();
    const { colors } = useTheme();
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const isLegacy = visibleClasses.length > 0 && !visibleClasses[0].source;
    const date = dateForDay(weekStart, dayID, 0);
    const thisWeek = dateForDay(now.today, 1, 0);

    const handleRefresh = async () => {
        const result = await refreshSchedule();

        switch (result.status) {
            case 'UPDATED':
                Alert.alert("Zaktualizowano plan", "Pobrano nowe dane z serwerów Moria.");
                break;
            case 'UP_TO_DATE':
                Alert.alert("Plan aktualny", "Nie znaleziono zmian na serwerach Moria.");
                break;
            case 'PARTIAL':
                Alert.alert('Plan zaktualizowany częściowo', 'Nie udało się odświeżyć wybranych planów.\n' + result.failed.join('\n'));
                break;
            case 'LEGACY':
                Alert.alert('Stary plan', 'Po zmianie Morii wybierz zajęcia ponownie w ustawieniach.');
                break;
            case 'FAILED':
                Alert.alert("Błąd aktualizacji planu", "Upewnij się, że serwery Moria są dostępne.");
                break;
        }
    };

    const topPadding = insets.top > 0
        ? insets.top
        : (initialWindowMetrics?.insets.top ?? 47);

    const { entries, gaps } = timeline(visibleClasses.filter(cls => occursOn(cls, date)));
    const selectedClass = entries.find(e => e.cls.id === selectedId)?.cls ?? null;
    const minHour = Math.min(10, ...entries.map(e => Math.floor(e.start / 60)));
    const maxHour = Math.max(20, ...entries.map(e => Math.ceil(e.end / 60)));
    const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i);

    if (visibleClasses.length === 0) {
        return <EmptyPlan/>;
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topPadding }]}>
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{DAY_NAMES[dayID]}</Text>
                <View style={styles.headerActions}>
                    <TouchableOpacity
                        onPress={handleRefresh}
                        style={styles.actionButton}
                        disabled={isRefreshing}
                    >
                        {isRefreshing ? (
                            <ActivityIndicator size="small" color={String(colors.text)} />
                        ) : (
                            <Ionicons name="refresh-outline" size={28} color={String(colors.text)} />
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => router.push('/settings')}
                        style={styles.actionButton}
                    >
                        <Ionicons name="options-outline" size={28} color={String(colors.text)} />
                    </TouchableOpacity>
                </View>
            </View>

            {isLegacy ? (
                <TouchableOpacity style={styles.legacyNotice} onPress={() => router.push('/settings')}>
                    <Text style={{ color: colors.text }}>Stary plan bez aktualizacji. Wybierz zajęcia ponownie w ustawieniach.</Text>
                </TouchableOpacity>
            ) : (
                <View style={styles.dateBar}>
                    <TouchableOpacity accessibilityLabel="Poprzedni tydzień" hitSlop={8} onPress={() => setWeekStart(dateForDay(weekStart, 1, -1))}>
                        <Ionicons name="chevron-back" size={22} color={String(colors.text)} />
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel="Wróć do bieżącego tygodnia" hitSlop={8} onPress={() => setWeekStart(thisWeek)} style={{ flexShrink: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '600', textAlign: 'center' }}>
                            {formatDate(date)}{date === now.today ? ' · Dzisiaj' : weekStart !== thisWeek ? ' · Wróć do tego tygodnia' : ''}
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel="Następny tydzień" hitSlop={8} onPress={() => setWeekStart(dateForDay(weekStart, 1, 1))}>
                        <Ionicons name="chevron-forward" size={22} color={String(colors.text)} />
                    </TouchableOpacity>
                </View>
            )}

            {isLoading ? (
                <Text style={[styles.statusText, { color: colors.text }]}>Ładowanie...</Text>
            ) : (entries.length === 0) ? (
                <FreeDay/>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Główny kontener siatki */}
                    <View style={{ height: (maxHour - minHour) * HOUR_HEIGHT, position: 'relative', marginTop: 10 }}>

                        {/* Rysowanie linii godzinowych */}
                        {hours.map(hour => (
                            <View
                                key={hour}
                                style={[styles.gridLineContainer, { top: (hour - minHour) * HOUR_HEIGHT }]}
                            >
                                <Text style={[styles.timeLabel, { color: colors.text }]}>
                                    {`${hour}:00`}
                                </Text>
                                <View style={[styles.gridLine, { borderBottomColor: colors.border }]} />
                            </View>
                        ))}

                        {gaps.map(gap => (
                            <View
                                key={gap.startMins}
                                style={[
                                    styles.gapContainer,
                                    {
                                        top: (gap.startMins - minHour * 60) * PIXELS_PER_MINUTE,
                                        height: gap.durationMins * PIXELS_PER_MINUTE,
                                    }
                                ]}
                            >
                                <View style={[styles.gapPill, { backgroundColor: colors.border }]}>
                                    <Ionicons name="cafe-outline" size={14} color={String(colors.text)} style={{ opacity: 0.8, marginRight: 6 }} />
                                    <Text style={[styles.gapText, { color: colors.text }]}>
                                        {formatGapDuration(gap.durationMins)}
                                    </Text>
                                </View>
                            </View>
                        ))}

                        {/* Rysowanie kafelków zajęć */}
                        <View style={styles.cardArea} pointerEvents="box-none">
                            {entries.map(({ cls, start, end, column, columns }) => (
                                <ClassCard
                                    key={cls.id}
                                    cls={cls}
                                    colors={colors}
                                    column={column}
                                    columns={columns}
                                    topPosition={(start - minHour * 60) * PIXELS_PER_MINUTE}
                                    classHeight={(end - start) * PIXELS_PER_MINUTE}
                                    onPress={() => setSelectedId(cls.id)}
                                />
                            ))}
                        </View>

                        {date === now.today && now.minutes >= minHour * 60 && now.minutes <= maxHour * 60 && (
                            <View
                                style={[
                                    styles.currentTimeContainer,
                                    {
                                        top: (now.minutes - minHour * 60) * PIXELS_PER_MINUTE
                                    }
                                ]}
                            >
                                <View style={styles.currentTimeLine} />
                            </View>
                        )}
                    </View>
                </ScrollView>
            )}

            <ClassDetailsModal
                cls={selectedClass}
                visible={selectedClass !== null}
                onClose={() => setSelectedId(null)}
                colors={colors}
            />

        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingHorizontal: 20, paddingTop: 10, paddingBottom: 15,
    },
    headerTitle: { flex: 1, fontSize: 32, fontWeight: 'bold' },
    dateBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14 },
    legacyNotice: { marginHorizontal: 20, marginBottom: 16, padding: 12, borderRadius: 10, backgroundColor: '#4F46E51A' },
    manageButton: { padding: 4 },
    statusText: { textAlign: 'center', marginTop: 40, fontSize: 16 },
    scrollContent: {
        paddingBottom: 120,
    },
    gridLineContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    timeLabel: {
        width: 50,
        textAlign: 'right',
        paddingRight: 8,
        fontSize: 12,
        opacity: 0.6,
        marginTop: -7,
    },
    gridLine: {
        flex: 1,
        borderBottomWidth: 1,
        opacity: 0.5,
    },
    cardArea: { position: 'absolute', top: 0, bottom: 0, left: 55, right: 15 },
    classCard: {
        position: 'absolute',
        borderRadius: 8,
        borderWidth: 1,
        flexDirection: 'row',
        overflow: 'hidden',
    },
    cardIndicator: {
        width: 4,
        backgroundColor: '#4F46E5',
        height: '100%',
    },
    cardContent: {
        flex: 1,
        padding: 8,
        justifyContent: 'flex-start',
    },
    classSubject: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    detailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    iconText: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    icon: {
        opacity: 0.6,
        marginRight: 4,
    },
    infoText: {
        fontSize: 15,
        opacity: 0.8,
    },
    pillsRow: {
        flexDirection: 'row',
        marginTop: 2,
        flexWrap: 'wrap',
    },
    pill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
        marginRight: 6,
        marginTop: 4,
    },
    typePillText: {
        color: '#4F46E5',
        fontSize: 13,
        fontWeight: '700',
    },
    groupPillText: {
        fontSize: 13,
        fontWeight: '600',
        opacity: 0.8,
    },
    currentTimeContainer: {
        position: 'absolute',
        // left: 45,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        // zIndex: 50,
        zIndex: -1,
        transform: [{ translateY: -4 }],
    },
    currentTimeLine: {
        flex: 1,
        height: 3,
        backgroundColor: '#EF4444',
        opacity: 1
    },
    gapContainer: {
        position: 'absolute',
        left: 55,
        right: 15,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1,
    },
    gapPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        opacity: 0.8,
    },
    gapText: {
        fontSize: 12,
        fontWeight: '600',
        opacity: 0.8,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    actionButton: {
        padding: 4,
        marginLeft: 12,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    expandedCard: {
        width: '100%',
        maxWidth: 350,
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    expandedCardContent: {
        padding: 24,
    },
    expandedTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    expandedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
    },
    expandedText: {
        flex: 1,
        fontSize: 16,
        marginLeft: 12,
        fontWeight: '500',
        opacity: 0.9,
    },
});
