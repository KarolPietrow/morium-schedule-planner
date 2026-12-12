import { Redirect, type Href } from 'expo-router';
import { useSchedule } from '@/context/ScheduleContext';
import { hasWeekend, weekday } from '@/utils/dates';

const tabs = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export default function Index() {
    const { isLoading, visibleClasses, now } = useSchedule();
    if (isLoading) return null;
    const day = weekday(now.today);
    const tab = day >= 6 && !hasWeekend(visibleClasses) ? 'monday' : tabs[day - 1];
    return <Redirect href={`/(tabs)/${tab}` as Href} />;
}
