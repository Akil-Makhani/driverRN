/**
 * Who to call at each end of the trip: the pickup contact and the delivery
 * contact, each with its own Call button. A side with no name and no number
 * is left out, and the card hides when neither has anything.
 * (Started as a port of company_details.dart.)
 */
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, Text, View } from 'react-native';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import type { Address, TripDetailsData } from '@/types/trip';
import { SectionCard } from './section-card';
import { themed } from '@/core/theme/themed';

export function CompanyDetails({ details }: { details: TripDetailsData | null }) {
  const pickup = details?.pickupAddress;
  const drop = details?.deliveries?.[0]?.address;
  const hasInfo = (a?: Address) => !!(a?.contactName?.trim() || a?.contactNumber?.trim());

  if (!hasInfo(pickup) && !hasInfo(drop)) return null;

  return (
    <SectionCard icon="card-account-phone-outline" title={Strings.contactsTitle}>
      <View style={styles.list}>
        {hasInfo(pickup) ? (
          <ContactRow kind="pickup" title={Strings.pickupContact} address={pickup} />
        ) : null}
        {hasInfo(drop) ? <ContactRow kind="drop" title={Strings.dropContact} address={drop} /> : null}
      </View>
    </SectionCard>
  );
}

function ContactRow({
  kind,
  title,
  address,
}: {
  kind: 'pickup' | 'drop';
  title: string;
  address?: Address;
}) {
  const phone = address?.contactNumber?.trim() ?? '';
  const name = address?.contactName?.trim() || address?.companyName?.trim() || '—';
  const color = kind === 'pickup' ? AppColors.success500 : AppColors.error500;

  return (
    <View style={styles.row}>
      <View style={[styles.bar, { backgroundColor: color }]} />
      <View style={styles.text}>
        <Text style={[styles.kind, { color }]}>{title}</Text>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={phone ? styles.phone : styles.noPhone}>{phone || Strings.noContactNumber}</Text>
      </View>
      {phone ? (
        // Guarded: `tel:` with no number opens a blank dialer.
        <Pressable
          onPress={() => void Linking.openURL(`tel:${phone}`)}
          style={styles.call}
          hitSlop={6}
          accessibilityLabel={`${Strings.callAction} ${name}`}
        >
          <Ionicons name="call" size={16} color={AppColors.white} />
          <Text style={styles.callText}>{Strings.callAction}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  list: { gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: Primary.c100,
  },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  text: { flex: 1, marginLeft: 10 },
  kind: { ...Typography.caption.extraBold, letterSpacing: 0.6 },
  name: { ...Typography.body1.extraBold, color: AppColors.text, marginTop: 1 },
  phone: { ...Typography.body2.semiBold, color: TextShade.c700, marginTop: 1 },
  noPhone: { ...Typography.body2.medium, color: TextShade.c500, marginTop: 1 },
  call: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 22,
    backgroundColor: AppColors.primary,
  },
  callText: { ...Typography.button2.extraBold, color: AppColors.white },
}));
