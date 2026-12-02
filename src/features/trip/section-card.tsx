/**
 * The trip screen's section box: a rounded card with an icon and a title, so
 * each block (route, load, photos, contacts) reads as its own piece instead
 * of text running between grey bands.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Text, View } from 'react-native';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function SectionCard({
  icon,
  title,
  subtitle,
  right,
  children,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name={icon} size={18} color={AppColors.primary} />
        </View>
        <View style={styles.titles}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = themed(() => ({
  card: {
    marginHorizontal: 15,
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
  },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Primary.c100,
  },
  titles: { flex: 1, marginLeft: 10 },
  title: { ...Typography.body1.extraBold, color: AppColors.text },
  subtitle: { ...Typography.caption.regular, color: TextShade.c700, marginTop: 1 },
}));
