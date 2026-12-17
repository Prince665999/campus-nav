import { ScrollView } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { BuildingRooms } from '@/components/BuildingRooms';
import { GreenScreen, CONTENT_TOP } from '@/components/GreenScreen';
import { SPACING } from '@/constants/theme';

export default function BuildingRoomsScreen() {
  const { name } = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: String(name || 'Rooms') }} />
      <GreenScreen>
        <ScrollView
          contentContainerStyle={{ padding: SPACING.md, paddingTop: CONTENT_TOP }}
        >
          <BuildingRooms
            buildingName={String(name)}
            onOpenRoom={(room) => router.push(`/place/${room.id}`)}
          />
        </ScrollView>
      </GreenScreen>
    </>
  );
}