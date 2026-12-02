/**
 * Port of lib/screens/trip_detail/subview/{pickup_loading_detail,
 * upload_button_image_view}.dart.
 *
 * The trip's photos, in one sideways row (the loaded goods are in LoadTabs).
 * Both the upload and
 * the delete are only offered at statusNumber 3 (at pickup) — once the trip is
 * in transit the attachments are locked, as in the Flutter build.
 */
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { DocumentType, type DocumentTypeValue, TripStatusNumber } from '@/core/constants/enums';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import type { TripDetailsData } from '@/types/trip';
import { openPhotoViewer } from './photo-viewer';
import { SectionCard } from './section-card';
import { MAX_PHOTOS_PER_SLOT, type TripFiles, useTripDetailStore } from './trip-detail-store';
import { themed } from '@/core/theme/themed';

interface Props {
  details: TripDetailsData | null;
  files: TripFiles;
  onUpload: (documentType: string) => void;
  onDelete: (documentType: string, key: string) => void;
}

export function PickupLoadingDetail({ details, files, onUpload, onDelete }: Props) {
  // A tempo load's photos were required at Confirm Load and went to the
  // office with it, so here they are only shown. A truck trip still adds its
  // weight slip and invoice at the pickup, as before.
  const isTempo = details?.orderKind === 'tempo';
  const editable = !isTempo && details?.statusNumber === TripStatusNumber.pickup;
  const uploading = useTripDetailStore((s) => s.uploading);

  const slots: { type: DocumentTypeValue; label: string }[] = isTempo
    ? [
        { type: DocumentType.loadingImage, label: Strings.loadingPhoto },
        { type: DocumentType.weightSlip, label: Strings.weightSlipPhoto },
        { type: DocumentType.invoice, label: Strings.companyInvoicePhoto },
      ]
    : [
        { type: DocumentType.weightSlip, label: Strings.weightSlip },
        { type: DocumentType.invoice, label: Strings.invoice },
      ];

  // Delivered: the delivery photo and proof of delivery, shown with the rest.
  const deliverySlots: { type: DocumentTypeValue; label: string }[] = isTempo
    ? [
        { type: DocumentType.deliveryImage, label: Strings.deliveryPhoto },
        { type: DocumentType.proofOfDelivery, label: Strings.proofOfDeliveryPhoto },
      ].filter((slot) => files[slot.type].length > 0)
    : [];
  const allSlots = [...slots, ...deliverySlots];

  return (
    // "Upload Photo" only while photos can still be added here; after that
    // they are the trip's photos, already with the office.
    <SectionCard
      icon={editable ? 'camera-plus-outline' : 'image-multiple-outline'}
      title={editable ? Strings.uploadPhoto : Strings.tripPhotos}
      subtitle={editable ? undefined : Strings.tripPhotosSent}
    >
      {/* Every photo in one row that scrolls sideways, each named under it,
          instead of one row per kind stacked down the page. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {allSlots.map((slot) => {
          const list = files[slot.type];
          const canAdd = editable && list.length < MAX_PHOTOS_PER_SLOT;
          return (
            <View key={slot.type} style={styles.group}>
              {list.map((photo, i) => (
                <View key={photo.key} style={styles.item}>
                  <View style={styles.photoBox}>
                    <Pressable onPress={() => openPhotoViewer(slot.label, list, i)}>
                      <Image source={{ uri: photo.uri }} style={styles.photo} />
                    </Pressable>
                    {editable ? (
                      <Pressable
                        onPress={() => onDelete(slot.type, photo.key)}
                        style={styles.remove}
                        hitSlop={8}
                        accessibilityLabel={Strings.profilePhotoRemove}
                      >
                        <Ionicons name="close" size={14} color={AppColors.white} />
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={styles.caption} numberOfLines={2}>
                    {list.length > 1 ? `${slot.label} ${i + 1}` : slot.label}
                  </Text>
                </View>
              ))}
              {uploading === slot.type ? (
                <View style={styles.item}>
                  <View style={styles.photoBox}>
                    <View style={[styles.photo, styles.addTile]}>
                      <ActivityIndicator color={AppColors.primary} />
                    </View>
                  </View>
                  <Text style={styles.caption} numberOfLines={2}>
                    {slot.label}
                  </Text>
                </View>
              ) : canAdd ? (
                <View style={styles.item}>
                  <View style={styles.photoBox}>
                    <Pressable
                      onPress={() => onUpload(slot.type)}
                      disabled={uploading != null}
                      style={[styles.photo, styles.addTile]}
                    >
                      <Ionicons name="add" size={26} color={AppColors.primary} />
                      <Text style={styles.addText}>{Strings.addPhoto}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.caption} numberOfLines={2}>
                    {slot.label}
                  </Text>
                </View>
              ) : list.length === 0 ? (
                <View style={styles.item}>
                  <View style={styles.photoBox}>
                    <View style={[styles.photo, styles.emptyTile]}>
                      <Ionicons name="image-outline" size={22} color={TextShade.c500} />
                      <Text style={styles.emptyText}>{Strings.noPhoto}</Text>
                    </View>
                  </View>
                  <Text style={styles.caption} numberOfLines={2}>
                    {slot.label}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </SectionCard>
  );
}

const styles = themed(() => ({
  strip: { gap: 12, paddingRight: 8 },
  group: { flexDirection: 'row', gap: 12 },
  item: { width: 104 },
  photoBox: { paddingTop: 6, paddingRight: 6 },
  caption: {
    ...Typography.caption.extraBold,
    color: AppColors.text,
    marginTop: 6,
    paddingRight: 6,
  },
  photo: {
    width: 98,
    height: 98,
    borderRadius: 12,
    backgroundColor: Primary.c100,
    borderWidth: 1,
    borderColor: Primary.c300,
  },
  remove: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.error500,
    borderWidth: 2,
    borderColor: AppColors.white,
  },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Primary.c300,
    backgroundColor: Primary.c100,
  },
  addText: { ...Typography.caption.regular, color: AppColors.primary, marginTop: 2 },
  emptyTile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
    backgroundColor: AppColors.white,
  },
  emptyText: { ...Typography.caption.semiBold, color: TextShade.c500, marginTop: 4 },
}));
