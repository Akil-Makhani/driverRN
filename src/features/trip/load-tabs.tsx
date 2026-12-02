/**
 * One table for the trip's goods, with two tabs: what the customer ordered and
 * what the driver actually loaded at pickup. Replaces the two stacked tables.
 * The loaded tab opens by default once there is a confirmed load.
 */
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import type { TripDetailsData } from '@/types/trip';
import { ProductTable, type ProductRow } from './product-table';
import { SectionCard } from './section-card';
import { themed } from '@/core/theme/themed';

type Tab = 'ordered' | 'loaded';

interface Line {
  qty?: number;
  weight?: number;
  product?: { name?: string };
  subItem?: { name?: string };
  changeInProduct?: { name?: string };
  changeInSubItem?: { name?: string };
}

/** Rows and totals; a changed line reports the substituted product. */
function tableOf(lines: Line[]): { rows: ProductRow[]; total: ProductRow } {
  const rows = lines.map((p) => {
    const product = p.changeInProduct ?? p.product;
    const subItem = p.changeInSubItem ?? p.subItem;
    return {
      label: `${product?.name ?? ''}${subItem?.name ? ` ${subItem.name}` : ''}`,
      qty: `${Math.trunc(p.qty ?? 0)}Box`,
      weight: `${Math.trunc(p.weight ?? 0)}KG`,
    };
  });
  const qty = lines.reduce((sum, p) => sum + (p.qty ?? 0), 0);
  const weight = lines.reduce((sum, p) => sum + (p.weight ?? 0), 0);
  return {
    rows,
    total: { label: Strings.total, qty: `${Math.trunc(qty)}Box`, weight: `${Math.trunc(weight)}KG` },
  };
}

export function LoadTabs({ details }: { details: TripDetailsData | null }) {
  const ordered = (details?.productDifferences?.requested ?? []) as Line[];
  const loaded = (details?.productDifferences?.dispatched ?? []) as Line[];
  const isLoaded = !!details?.isOrderLoaded && loaded.length > 0;

  const [tab, setTab] = useState<Tab>(isLoaded ? 'loaded' : 'ordered');
  // The load is confirmed while the screen is open: show it.
  useEffect(() => {
    if (isLoaded) setTab('loaded');
  }, [isLoaded]);

  if (ordered.length === 0 && loaded.length === 0) return null;

  const showing = tab === 'loaded' ? loaded : ordered;
  const { rows, total } = tableOf(showing);

  return (
    <SectionCard icon="package-variant-closed" title={Strings.loadDetails}>
      <View style={styles.tabs}>
        {/* The driver's own load first, the customer's order second. */}
        <TabButton label={Strings.tabLoadedByYou} active={tab === 'loaded'} onPress={() => setTab('loaded')} />
        <TabButton label={Strings.tabCustomerOrder} active={tab === 'ordered'} onPress={() => setTab('ordered')} />
      </View>

      {tab === 'loaded' && !isLoaded ? (
        <Text style={styles.empty}>{Strings.loadNotYetLoaded}</Text>
      ) : (
        <View style={styles.table}>
          <ProductTable rows={rows} total={total} />
        </View>
      )}
    </SectionCard>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tab, active ? styles.tabActive : null]}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.tabText, active ? styles.tabTextActive : null]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  tabs: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    backgroundColor: Primary.c100,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: AppColors.primary },
  tabText: { ...Typography.body2.extraBold, color: TextShade.c700 },
  tabTextActive: { color: AppColors.white },
  table: { borderRadius: 8, borderWidth: 1, borderColor: Primary.c300, overflow: 'hidden' },
  empty: {
    ...Typography.body2.medium,
    color: TextShade.c700,
    textAlign: 'center',
    paddingVertical: 18,
  },
}));
