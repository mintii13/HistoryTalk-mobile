import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ARCHIVE } from '@/components/archive';
import { Mascot, type MascotAccessory } from '@/components/mascot/mascot';
import { Text } from '@/components/ui/text';
import { CARD, TEXT } from '@/constants/palette';
import { getSeason, SEASON_GREETING, type Season } from '@/lib/season';

const SEASON_ACCESSORY: Record<Season, MascotAccessory> = {
  tet: 'mai',
  reunification: 'flag',
  national: 'flag',
  'mid-autumn': 'lantern',
  teacher: 'flowers',
};

/**
 * Loi chao ngay le do mascot dong ho cat dan — giong loi chao trong MascotCompanion ben web.
 * Chi hien trong dip le; ngoai dip le the nay an di.
 */
export function SeasonGreetingCard() {
  const season = useMemo(() => getSeason(), []);
  if (!season) return null;

  return (
    <View style={s.card}>
      <View style={s.mascot}>
        <Mascot size={64} mood="happy" accessory={SEASON_ACCESSORY[season]} />
      </View>
      <Text style={s.greeting}>{SEASON_GREETING[season]}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ARCHIVE.hairline,
  },
  mascot: { width: 64, alignItems: 'center', justifyContent: 'flex-end' },
  greeting: { flex: 1, minWidth: 0, color: TEXT, fontSize: 14, fontWeight: '600', lineHeight: 20 },
});
