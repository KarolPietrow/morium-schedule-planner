import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, Keyboard, ActivityIndicator, FlatList, ScrollView } from 'react-native';
import { useTheme } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ParsedClass, ScheduleBasicInfo, Semester } from "@/types";
import { fetchSchedule, fetchSchedulesList, fetchSemesters } from "@/api/universityApi";
import { useSchedule } from "@/context/ScheduleContext";
import { classWhen, warsawNow } from '@/utils/dates';

interface GroupedSubject {
    subjectName: string;
    classes: ParsedClass[];
}

export default function AddClasses() {
    const { colors, dark } = useTheme();
    const { savedClasses, addClass, removeClass } = useSchedule();

    const [schedules, setSchedules] = useState<ScheduleBasicInfo[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [semesters, setSemesters] = useState<Semester[]>([]);
    const [semester, setSemester] = useState<Semester>();
    const [isLoadingSchedules, setIsLoadingSchedules] = useState(true);
    const [hasSchedulesError, setHasSchedulesError] = useState(false);
    const listRequestId = useRef(0);

    const [selectedSchedule, setSelectedSchedule] = useState<ScheduleBasicInfo | null>(null);
    const [groupedClasses, setGroupedClasses] = useState<GroupedSubject[]>([]);
    const [isLoadingClasses, setIsLoadingClasses] = useState(false);
    const [hasClassesError, setHasClassesError] = useState(false);
    const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
    const classesRequestId = useRef(0);

    useEffect(() => {
        loadSchedulesList();
        return () => {
            listRequestId.current++;
            classesRequestId.current++;
        };
    }, []);

    const loadSchedulesList = async (choice?: Semester) => {
        const requestId = ++listRequestId.current;
        setHasSchedulesError(false);
        setIsLoadingSchedules(true);
        setSchedules([]);
        setSemester(choice);
        try {
            if (!choice) {
                const available = await fetchSemesters();
                if (requestId !== listRequestId.current) return;
                const today = warsawNow().today;
                choice = available.find(s => s.end >= today) ?? available[available.length - 1];
                setSemesters(available);
                setSemester(choice);
            }
            const list = await fetchSchedulesList(choice);
            if (requestId === listRequestId.current) setSchedules(list);
        } catch {
            if (requestId === listRequestId.current) setHasSchedulesError(true);
        } finally {
            if (requestId === listRequestId.current) setIsLoadingSchedules(false);
        }
    };

    const handleSelectSchedule = async (schedule: ScheduleBasicInfo) => {
        const requestId = ++classesRequestId.current;
        Keyboard.dismiss();
        setSelectedSchedule(schedule);
        setExpandedSubject(null);
        setGroupedClasses([]);
        setHasClassesError(false);
        setIsLoadingClasses(true);

        try {
            const parsedData = await fetchSchedule(schedule);
            if (requestId !== classesRequestId.current) return;

            const grouped: Record<string, ParsedClass[]> = Object.create(null);
            parsedData.forEach(cls => {
                if (!grouped[cls.subject]) {
                    grouped[cls.subject] = [];
                }
                grouped[cls.subject].push(cls);
            });

            const groupedArray: GroupedSubject[] = Object.keys(grouped).map(key => ({
                subjectName: key,
                classes: grouped[key]
            }));

            groupedArray.sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'pl'));
            setGroupedClasses(groupedArray);
        } catch {
            if (requestId === classesRequestId.current) setHasClassesError(true);
        } finally {
            if (requestId === classesRequestId.current) setIsLoadingClasses(false);
        }
    };

    const filteredSchedules = schedules.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const renderScheduleItem = ({ item }: { item: ScheduleBasicInfo }) => (
        <TouchableOpacity
            style={[styles.listItem, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => handleSelectSchedule(item)}
        >
            <Text style={{ color: colors.text, flex: 1 }}>{item.name}</Text>
            <Ionicons name="chevron-forward" size={20} color={String(colors.text)} style={{ opacity: 0.5 }} />
        </TouchableOpacity>
    );

    const renderGroupedSubject = ({ item }: { item: GroupedSubject }) => {
        const isExpanded = expandedSubject === item.subjectName;

        return (
            <View style={[styles.accordionContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TouchableOpacity
                    style={styles.accordionHeader}
                    onPress={() => setExpandedSubject(isExpanded ? null : item.subjectName)}
                >
                    <Text style={[styles.accordionTitle, { color: colors.text }]}>{item.subjectName}</Text>
                    <Ionicons
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={String(colors.text)}
                        style={{ opacity: 0.5 }}
                    />
                </TouchableOpacity>

                {isExpanded && (
                    <View style={[styles.accordionContent, { borderTopColor: colors.border }]}>
                        {item.classes.map(cls => {
                            const isSaved = savedClasses.some(saved => saved.id === cls.id);

                            return (
                                <View key={cls.id} style={[styles.classRow, { borderBottomColor: colors.border }]}>
                                    <View style={styles.classInfo}>
                                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                                            {cls.type} {cls.group ? `- Gr. ${cls.group}` : ''}
                                        </Text>
                                        <Text style={{ color: colors.text, opacity: 0.7, fontSize: 13, marginTop: 2 }}>
                                            {classWhen(cls)}
                                        </Text>
                                        <Text style={{ color: colors.text, opacity: 0.7, fontSize: 13 }}>
                                            {cls.lecturer}
                                        </Text>
                                        {cls.note && <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }}>{cls.note}</Text>}
                                    </View>

                                    <TouchableOpacity
                                        style={[styles.actionButton, { backgroundColor: isSaved ? '#EF444420' : '#4F46E520' }]}
                                        onPress={() => {
                                            if (isSaved) {
                                                removeClass(cls.id);
                                            } else if (selectedSchedule) {
                                                addClass(cls);
                                            }
                                        }}
                                    >
                                        <Ionicons
                                            name={isSaved ? "trash-outline" : "add"}
                                            size={20}
                                            color={isSaved ? "#EF4444" : "#4F46E5"}
                                        />
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>
        );
    };

    return (
        <View style={styles.searchSection}>
            {!selectedSchedule ? (
                <>
                    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
                        {semesters.map(s => (
                            <TouchableOpacity key={s.id} accessibilityRole="button"
                                accessibilityState={{ selected: semester?.id === s.id }}
                                onPress={() => loadSchedulesList(s)}
                                style={[styles.semester, { backgroundColor: semester?.id === s.id ? '#4F46E5' : colors.card }]}>
                                <Text style={{ color: semester?.id === s.id ? '#FFF' : colors.text, fontWeight: '600' }}>{s.name}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                    <TextInput
                        style={[styles.searchInput, { backgroundColor: colors.card, color: colors.text, borderColor: colors.border }]}
                        placeholder="Wyszukaj kierunek..."
                        placeholderTextColor={dark ? '#A1A1AA' : '#71717A'}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {isLoadingSchedules ? (
                        <View style={{ alignSelf: "center" }}>
                            <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 20 }} />
                            <Text style={{ color: colors.text }}>Łączenie z serwerami Moria...</Text>
                        </View>
                    ) : hasSchedulesError ? (
                        <View style={[styles.feedbackCard, { borderColor: colors.border }]}>
                            <Text style={[styles.feedbackTitle, { color: colors.text }]}>Nie udało się pobrać kierunków</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={() => loadSchedulesList(semester)}>
                                <Text style={styles.retryButtonText}>Spróbuj ponownie</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <FlatList
                            data={filteredSchedules}
                            ListEmptyComponent={
                                <Text style={[styles.feedbackText, { color: colors.text }]}>
                                    {schedules.length ? 'Brak pasujących kierunków.' : 'Moria nie udostępnia jeszcze planów na ten semestr.'}
                                </Text>
                            }
                            keyExtractor={item => item.id.toString()}
                            renderItem={renderScheduleItem}
                            contentContainerStyle={styles.listContainer}
                            keyboardShouldPersistTaps="handled"
                        />
                    )}
                </>
            ) : (
                <>
                    <View style={[styles.selectedHeader, { borderBottomColor: colors.border }]}>
                        <TouchableOpacity style={styles.backButton} onPress={() => {
                            classesRequestId.current += 1;
                            setSelectedSchedule(null);
                        }}>
                            <Ionicons name="arrow-back" size={24} color="#4F46E5" />
                            <Text style={styles.backButtonText}>Wróć</Text>
                        </TouchableOpacity>
                        <Text style={[styles.selectedTitle, { color: colors.text }]} numberOfLines={1}>
                            {selectedSchedule.name}
                        </Text>
                    </View>

                    {isLoadingClasses ? (
                        <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 20 }} />
                    ) : hasClassesError ? (
                        <View style={[styles.feedbackCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                            <Ionicons name="cloud-offline-outline" size={40} color={String(colors.text)} style={styles.feedbackIcon} />
                            <Text style={[styles.feedbackTitle, { color: colors.text }]}>Nie udało się pobrać przedmiotów</Text>
                            <Text style={[styles.feedbackText, { color: colors.text }]}>Sprawdź połączenie i spróbuj ponownie.</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={() => handleSelectSchedule(selectedSchedule)}>
                                <Text style={styles.retryButtonText}>Spróbuj ponownie</Text>
                            </TouchableOpacity>
                        </View>
                    ) : groupedClasses.length === 0 ? (
                        <View style={[styles.feedbackCard, { borderColor: colors.border }]}>
                            <Ionicons name="book-outline" size={40} color={String(colors.text)} style={styles.feedbackIcon} />
                            <Text style={[styles.feedbackTitle, { color: colors.text }]}>Brak dostępnych przedmiotów</Text>
                            <Text style={[styles.feedbackText, { color: colors.text }]}>Brak dostępnych przedmiotów w systemie UMCS Moria dla tego kierunku.</Text>
                        </View>
                    ) : (
                        <FlatList
                            data={groupedClasses}
                            keyExtractor={item => item.subjectName}
                            renderItem={renderGroupedSubject}
                            contentContainerStyle={styles.listContainer}
                            ListHeaderComponent={
                                <View style={[styles.instructionCard, {
                                    backgroundColor: dark ? 'rgba(165, 180, 252, 0.14)' : 'rgba(79, 70, 229, 0.10)',
                                    borderColor: dark ? 'rgba(165, 180, 252, 0.55)' : 'rgba(79, 70, 229, 0.35)',
                                    borderLeftColor: dark ? '#A5B4FC' : '#4F46E5',
                                }]}>
                                    <Ionicons name="information-circle" size={24} color={dark ? '#A5B4FC' : '#4F46E5'} />
                                    <Text style={[styles.instructionText, { color: colors.text }]}>
                                        Wybierz przedmioty z tego kierunku, które chcesz dodać do planu!
                                    </Text>
                                </View>
                            }
                        />
                    )}
                </>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    searchSection: { flex: 1 },
    semester: { borderRadius: 12, paddingVertical: 9, paddingHorizontal: 14 },
    searchInput: { margin: 16, height: 40, borderRadius: 8, paddingHorizontal: 12, borderWidth: 1 },
    listContainer: { padding: 16, paddingBottom: 40, gap: 10 },
    listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 8, borderWidth: 1, marginBottom: 8 },
    selectedHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
    backButton: { flexDirection: 'row', alignItems: 'center', marginRight: 12 },
    backButtonText: { color: '#4F46E5', fontSize: 16, fontWeight: '500', marginLeft: 4 },
    selectedTitle: { flex: 1, fontSize: 16, fontWeight: '600' },
    instructionCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderLeftWidth: 4, marginBottom: 8 },
    instructionText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '700' },
    feedbackCard: { alignItems: 'center', margin: 16, padding: 24, borderRadius: 12, borderWidth: 1 },
    feedbackIcon: { opacity: 0.45, marginBottom: 12 },
    feedbackTitle: { fontSize: 17, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
    feedbackText: { fontSize: 14, opacity: 0.7, textAlign: 'center', lineHeight: 20 },
    retryButton: { backgroundColor: '#4F46E5', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, marginTop: 20 },
    retryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
    accordionContainer: { borderRadius: 8, borderWidth: 1, marginBottom: 8, overflow: 'hidden' },
    accordionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
    accordionTitle: { fontSize: 15, fontWeight: '600', flex: 1, paddingRight: 10 },
    accordionContent: { borderTopWidth: 1 },
    classRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
    classInfo: { flex: 1, paddingRight: 12 },
    actionButton: { padding: 8, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
});
