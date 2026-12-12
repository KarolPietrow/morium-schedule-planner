import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import {Alert, Platform, StatusBar, useColorScheme} from 'react-native';
import React, {useEffect, useRef} from "react";
import {ScheduleProvider, useSchedule} from "@/context/ScheduleContext";
import { NavigationBar } from 'expo-navigation-bar';

export default function RootLayout() {
    return (
        <ScheduleProvider>
            <MainLayout/>
        </ScheduleProvider>
    )
}

function MainLayout() {
    const colorScheme = useColorScheme();

    const { isLoading, refreshSchedule } = useSchedule();
    const hasAutoRefreshed = useRef(false);

    useEffect(() => {
        if (!isLoading && !hasAutoRefreshed.current) {
            hasAutoRefreshed.current = true;

            const performAutoRefresh = async () => {
                const result = await refreshSchedule();
                if (result.status === 'PARTIAL') {
                    Alert.alert('Plan zaktualizowany częściowo', 'Nie udało się odświeżyć wybranych planów.\n' + result.failed.join('\n'));
                } else if (result.status === 'UPDATED') {
                    Alert.alert(
                        "Zaktualizowano plan",
                        "Pobrano nowe dane z serwerów Moria."
                    );
                }
            };
            performAutoRefresh();
        }
    }, [isLoading, refreshSchedule]);

    useEffect(() => {
        if (Platform.OS === 'android') {
            NavigationBar.setStyle(colorScheme === 'dark' ? 'dark' : 'light');
        }
    }, [colorScheme]);

    return (
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <StatusBar barStyle={(colorScheme === 'dark' ? "light-content" : "dark-content")} />
            <Stack>
                <Stack.Screen
                    name="index"
                    options={{headerShown: false}}
                />
                <Stack.Screen
                    name="(tabs)"
                    options={{headerShown: false}}
                />
                <Stack.Screen
                    name="settings"
                    options={{headerShown: false}}
                />
            </Stack>
        </ThemeProvider>
    )
}
