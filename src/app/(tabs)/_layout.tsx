import React from 'react';
import { Platform, View, Image, Text } from 'react-native';
import { useTheme } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { NativeTabs } from 'expo-router/native-tabs';
import { useSchedule } from '@/context/ScheduleContext';
import { DAY_NAMES, hasWeekend } from '@/utils/dates';

const weekdays = [
    { name: 'monday', icon: require('@/assets/images/weekIconsPL/pn.png') },
    { name: 'tuesday', icon: require('@/assets/images/weekIconsPL/wt.png') },
    { name: 'wednesday', icon: require('@/assets/images/weekIconsPL/sr.png') },
    { name: 'thursday', icon: require('@/assets/images/weekIconsPL/cz.png') },
    { name: 'friday', icon: require('@/assets/images/weekIconsPL/pt.png') },
];

export default function TabLayout() {
    const { colors } = useTheme();
    const { visibleClasses, isLoading } = useSchedule();

    if (isLoading) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
    const empty = visibleClasses.length === 0;
    const weekend = hasWeekend(visibleClasses);

    // Keep the five native iOS buttons. Seven days need a bar without a "More" menu.
    if (Platform.OS === 'ios' && !weekend) {
        return (
            <NativeTabs labelVisibilityMode="unlabeled" hidden={empty}>
                {weekdays.map(({ name, icon }, i) => (
                    <NativeTabs.Trigger key={name} name={name}>
                        <NativeTabs.Trigger.Label hidden>{DAY_NAMES[i + 1]}</NativeTabs.Trigger.Label>
                        <NativeTabs.Trigger.Icon src={icon} renderingMode="template" />
                    </NativeTabs.Trigger>
                ))}
                <NativeTabs.Trigger name="saturday" hidden />
                <NativeTabs.Trigger name="sunday" hidden />
            </NativeTabs>
        );
    }

    return (
        <Tabs screenOptions={{
            tabBarStyle: empty ? { display: 'none' } : undefined,
            tabBarShowLabel: false,
            headerShown: false,
        }}>
            {weekdays.map(({ name, icon }, i) => (
                <Tabs.Screen key={name} name={name} options={{
                    title: DAY_NAMES[i + 1],
                    tabBarIcon: ({ color }) => (
                        <Image source={icon} style={{ width: 30, height: 30, tintColor: color }} resizeMode="contain" />
                    ),
                }} />
            ))}
            <Tabs.Protected guard={weekend}>
                <Tabs.Screen name="saturday" options={{
                    title: DAY_NAMES[6],
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17, fontWeight: '700' }}>Sb</Text>,
                }} />
                <Tabs.Screen name="sunday" options={{
                    title: DAY_NAMES[7],
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17, fontWeight: '700' }}>Nd</Text>,
                }} />
            </Tabs.Protected>
        </Tabs>
    );
}
