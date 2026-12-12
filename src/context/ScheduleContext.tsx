import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { Alert, AppState, Button, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedClass, ParsedClass, RefreshResult } from '@/types';
import { fetchSchedule } from '@/api/universityApi';
import { ScheduleStore } from '@/utils/schedule';
import { defaultWeekStart, warsawNow } from '@/utils/dates';

interface ScheduleContextType {
    savedClasses: SavedClass[];
    visibleClasses: SavedClass[];
    addClass: (cls: ParsedClass) => Promise<void>;
    removeClass: (classId: string) => Promise<void>;
    refreshSchedule: () => Promise<RefreshResult>;
    isLoading: boolean;
    isRefreshing: boolean;
    now: ReturnType<typeof warsawNow>;
    weekStart: string;
    setWeekStart: (monday: string) => void;
}

const ScheduleContext = createContext<ScheduleContextType | undefined>(undefined);
const STORAGE_KEY = '@my_schedule';

export const ScheduleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [savedClasses, setSavedClasses] = useState<SavedClass[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [readFailed, setReadFailed] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [now, setNow] = useState(warsawNow);
    const [selectedWeek, setWeekStart] = useState<string>();
    const [store] = useState(() => new ScheduleStore(
        classes => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(classes)),
        setSavedClasses,
    ));

    useEffect(() => {
        if (readFailed) return;
        let active = true;
        async function loadSchedule() {
            try {
                const stored = await AsyncStorage.getItem(STORAGE_KEY);
                if (!active) return;
                store.restore(stored);
                setIsLoading(false);
            } catch {
                if (active) setReadFailed(true);
            }
        }
        loadSchedule();
        return () => { active = false; };
    }, [store, readFailed]);

    useEffect(() => {
        const tick = () => setNow(warsawNow());
        const timer = setInterval(tick, 60000);
        const listener = AppState.addEventListener('change', state => {
            if (state === 'active') tick();
        });
        return () => {
            listener.remove();
            clearInterval(timer);
        };
    }, []);

    useEffect(() => {
        setWeekStart(undefined);
    }, [now.today]);

    const update = async (edit: Promise<boolean>) => {
        try {
            await edit;
        } catch {
            Alert.alert('Nie udało się zapisać zmiany', 'Spróbuj ponownie.');
        }
    };

    const refreshSchedule = useCallback(async () => {
        setIsRefreshing(true);
        try {
            return await store.refresh(fetchSchedule);
        } finally {
            setIsRefreshing(false);
        }
    }, [store]);

    const visibleClasses = savedClasses.filter(c => c.source || !c.archived);
    const weekStart = selectedWeek ?? defaultWeekStart(now.today, visibleClasses);

    if (readFailed) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#FFF' }}>
                <Text style={{ color: '#18181B', textAlign: 'center' }}>
                    Nie udało się odczytać planu z urządzenia. Zachowaliśmy dotychczasowy zapis.
                </Text>
                <Button title="Spróbuj ponownie" onPress={() => setReadFailed(false)} />
            </View>
        );
    }

    return (
        <ScheduleContext.Provider value={{
            savedClasses, visibleClasses, isLoading, isRefreshing, refreshSchedule,
            addClass: cls => update(store.add(cls)),
            removeClass: id => update(store.remove(id)),
            now, weekStart, setWeekStart,
        }}>
            {children}
        </ScheduleContext.Provider>
    );
};

export const useSchedule = () => {
    const context = useContext(ScheduleContext);
    if (!context) throw new Error('useSchedule must be wrapped in a ScheduleProvider');
    return context;
};
