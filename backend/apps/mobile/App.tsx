import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { OrderType } from '@food-platform/shared';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  clearGuestTableSession,
  clearGuestTakeawayOrder,
  getGuestTableSession,
  getGuestTakeawayOrder,
  getLatestGuestTableSession,
} from './src/lib/storage';
import type {
  PersistedGuestTableSession,
  PersistedTakeawayOrder,
} from './src/lib/types';
import { ModeEntryScreen } from './src/screens/ModeEntryScreen';
import { MenuScreen } from './src/screens/MenuScreen';
import { TrackerScreen } from './src/screens/TrackerScreen';
import { COLORS } from './src/components/UiPrimitives';

type ScreenState =
  | { name: 'ENTRY' }
  | {
      name: 'MENU';
      mode: typeof OrderType.DINE_IN | typeof OrderType.TAKEAWAY;
      tableToken?: string;
    }
  | { name: 'TRACKER'; focus: 'DINE_IN' | 'TAKEAWAY' };

export default function App() {
  const [screen, setScreen] = useState<ScreenState>({ name: 'ENTRY' });
  const [activeTableSession, setActiveTableSession] =
    useState<PersistedGuestTableSession | null>(null);
  const [activeTakeaway, setActiveTakeaway] =
    useState<PersistedTakeawayOrder | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getLatestGuestTableSession(),
      getGuestTakeawayOrder(),
    ]).then(([tableSession, takeaway]) => {
      if (!active) return;
      if (tableSession) setActiveTableSession(tableSession);
      if (takeaway) setActiveTakeaway(takeaway);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectDineIn = async (tableToken: string) => {
    const existingForTable = await getGuestTableSession(tableToken);
    if (existingForTable) {
      setActiveTableSession(existingForTable);
    } else if (
      activeTableSession &&
      activeTableSession.tableToken !== tableToken
    ) {
      setActiveTableSession(null);
    }
    setScreen({ name: 'MENU', mode: OrderType.DINE_IN, tableToken });
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        {screen.name === 'ENTRY' ? (
          <ModeEntryScreen
            activeTableSession={activeTableSession}
            activeTakeaway={activeTakeaway}
            onSelectDineIn={(token) => {
              void handleSelectDineIn(token);
            }}
            onSelectTakeaway={() =>
              setScreen({ name: 'MENU', mode: OrderType.TAKEAWAY })
            }
            onResumeTableSession={(session) => {
              setActiveTableSession(session);
              setScreen({ name: 'TRACKER', focus: 'DINE_IN' });
            }}
            onResumeTakeaway={() =>
              setScreen({ name: 'TRACKER', focus: 'TAKEAWAY' })
            }
          />
        ) : screen.name === 'MENU' ? (
          <MenuScreen
            mode={screen.mode}
            tableToken={screen.tableToken}
            activeTableSession={
              screen.mode === OrderType.DINE_IN &&
              activeTableSession?.tableToken === screen.tableToken
                ? activeTableSession
                : null
            }
            activeTakeaway={
              screen.mode === OrderType.TAKEAWAY ? activeTakeaway : null
            }
            onBackToEntry={() => setScreen({ name: 'ENTRY' })}
            onTableSessionJoined={(joined) => {
              setActiveTableSession(joined);
              setScreen({ name: 'TRACKER', focus: 'DINE_IN' });
            }}
            onOrderCreated={({ dineInSession, takeawayOrder }) => {
              if (dineInSession) {
                setActiveTableSession(dineInSession);
                setScreen({ name: 'TRACKER', focus: 'DINE_IN' });
              } else if (takeawayOrder) {
                setActiveTakeaway(takeawayOrder);
                setScreen({ name: 'TRACKER', focus: 'TAKEAWAY' });
              }
            }}
            onOpenTracker={() =>
              setScreen({
                name: 'TRACKER',
                focus:
                  screen.mode === OrderType.DINE_IN ? 'DINE_IN' : 'TAKEAWAY',
              })
            }
          />
        ) : (
          <TrackerScreen
            dineInSession={
              screen.focus === 'DINE_IN' ? activeTableSession : null
            }
            takeawayOrder={screen.focus === 'TAKEAWAY' ? activeTakeaway : null}
            onOrderMoreDineIn={() =>
              setScreen({
                name: 'MENU',
                mode: OrderType.DINE_IN,
                tableToken: activeTableSession?.tableToken,
              })
            }
            onOrderMoreTakeaway={() => {
              void clearGuestTakeawayOrder();
              setActiveTakeaway(null);
              setScreen({ name: 'MENU', mode: OrderType.TAKEAWAY });
            }}
            onSessionClosed={() => {
              if (activeTableSession) {
                void clearGuestTableSession(activeTableSession.tableToken);
              }
              setActiveTableSession(null);
              setScreen({ name: 'ENTRY' });
            }}
            onTakeawayDone={() => setScreen({ name: 'ENTRY' })}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
});
