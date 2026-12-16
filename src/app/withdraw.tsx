/**
 * Wallet > Withdraw: the driver asks the office to pay out what the wallet
 * holds, Porter / Rapido style.
 *
 * 1. Where to be paid: a UPI ID or a bank account (saved once, changeable).
 * 2. How much: any amount typed (e.g. ₹300 of a ₹1,000 wallet), or chosen
 *    delivered trips (their earnings) - at least the minimum, at most what is
 *    available, one request at a time. A UPI payee can also upload their own
 *    QR code picture for the office to scan.
 * 3. The office pays every Tuesday (requests made up to Monday night), by UPI
 *    or bank outside the app, and marks it Paid with the UTR; the driver gets
 *    a notification and the payment shows in the wallet. A request still
 *    waiting can be cancelled here.
 *
 * Everything is checked again on the server (bst-api driverWithdraw.service).
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { TruckLoader } from '@/components/truck-loader';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { useLanguageStore, type Language } from '@/core/i18n/language';
import { WEEKDAYS, payoutDayText } from '@/core/utils/weekday';
import { WithdrawRepository } from '@/core/services/withdraw-repository';
import { useWalletPushRefresh } from '@/features/notification/use-wallet-push-refresh';
import { formatRupees, toAsciiDigits } from '@/core/utils/number-format';
import { themed } from '@/core/theme/themed';
import { isSuccess } from '@/types/api';
import type { AppException } from '@/core/api/errors';
import type {
  PayoutDetails,
  PayoutMethod,
  WithdrawOverview,
  WithdrawRequest,
  WithdrawStatus,
  WithdrawTrip,
} from '@/types/withdraw';
import { parsePayoutDetails } from '@/types/withdraw';

/**
 * UPI ID / UPI QR payouts are switched off for now: drivers withdraw to a
 * bank account only (holder name, account number, IFSC, checked with the
 * bank). The UPI and QR code below is kept; set this to true to bring the
 * "UPI ID / Bank account" choice back.
 */
const UPI_ENABLED = false;

/**
 * "Choose trips" (withdraw what particular delivered trips earned) is
 * switched off for now: the driver types the amount. The trip-wise code is
 * kept; set this to true to bring the "Type amount / Choose trips" choice back.
 */
const TRIP_WITHDRAW_ENABLED = false;

const MONTHS: Record<Language, string[]> = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  gu: ['જાન્યુઆરી', 'ફેબ્રુઆરી', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઑગસ્ટ', 'સપ્ટેમ્બર', 'ઑક્ટોબર', 'નવેમ્બર', 'ડિસેમ્બર'],
};

/** "Tuesday, 15 December" in the app language, for the payout day (India date). */
function dayLabel(iso?: string): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  // The server sends 00:00 India time; read the date in India time too.
  const ist = new Date(t + 330 * 60 * 1000);
  const language = useLanguageStore.getState().language;
  return `${WEEKDAYS[language][ist.getUTCDay()]}, ${ist.getUTCDate()} ${MONTHS[language][ist.getUTCMonth()]}`;
}

/**
 * Where the money goes: the UPI ID, or the bank account in full (holder
 * name, account number, IFSC, bank), so the driver sees exactly what the
 * office will pay to.
 */
function payToLine(d?: PayoutDetails): string {
  if (!d) return '';
  if (d.method === 'upi') return d.upiId || Strings.withdrawQrOnFile;
  return [d.accountName, `${Strings.withdrawAccountShort} ${d.accountNumber ?? ''}`, `IFSC ${d.ifsc ?? ''}`, d.bankName]
    .filter(Boolean)
    .join('\n');
}

const STATUS_LOOK = (): Record<WithdrawStatus, { text: () => string; color: string; bg: string }> => ({
  pending: {
    text: () => Strings.withdrawStatusPending,
    color: '#B54708',
    bg: tc('#FFFAEB'),
  },
  partial: {
    text: () => Strings.withdrawStatusPartial,
    color: '#175CD3',
    bg: tc('#EFF8FF'),
  },
  paid: {
    text: () => Strings.withdrawStatusPaid,
    color: AppColors.success500,
    bg: AppColors.success50,
  },
  rejected: {
    text: () => Strings.withdrawStatusRejected,
    color: AppColors.error500,
    bg: tc('#FEF3F2'),
  },
  cancelled: {
    text: () => Strings.withdrawStatusCancelled,
    color: TextShade.c600,
    bg: TextShade.c100,
  },
});

export default function WithdrawScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<WithdrawOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Payout details form.
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>(UPI_ENABLED ? 'upi' : 'bank');
  const [upiId, setUpiId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountNumber2, setAccountNumber2] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [bankName, setBankName] = useState('');
  /** The QR picture's key ('' = none) and what to show for it. */
  const [qrKey, setQrKey] = useState('');
  const [qrUri, setQrUri] = useState('');
  const [detailsError, setDetailsError] = useState('');
  /** The bank said this field is wrong: it turns red with the reason under it. */
  const [wrongField, setWrongField] = useState<{
    fields: WrongField[];
    text: string;
  } | null>(null);
  /** Red box for each wrong field; the words go under the last one. */
  const fieldError = (field: WrongField) =>
    wrongField?.fields.includes(field)
      ? wrongField.fields[wrongField.fields.length - 1] === field
        ? wrongField.text
        : ''
      : undefined;
  /** Typing in a red field clears the error. */
  const editField = (field: WrongField, set: (v: string) => void) => (v: string) => {
    set(v);
    if (wrongField?.fields.includes(field)) setWrongField(null);
  };

  /** Withdraw a typed amount, or chosen trips. */
  const [mode, setMode] = useState<'amount' | 'trips'>('amount');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const [busy, setBusy] = useState(false);
  /** While saving: what the bank is checking right now, shown in a card. */
  const [checking, setChecking] = useState<'bank' | 'upi' | null>(null);
  const [notice, setNotice] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await WithdrawRepository.overview();
      if (isSuccess(response) && response.data) {
        setData(response.data);
        setFailed(false);
        // No details yet: open the form straight away.
        if (!response.data.payoutDetails) setEditing(true);
      } else {
        setFailed(true);
      }
    } catch (e) {
      if (__DEV__) console.log('withdraw overview failed:', e);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);
  // Paid / not approved / wallet pushes reload this screen as they arrive.
  useWalletPushRefresh(load);

  const startEdit = () => {
    const d = data?.payoutDetails;
    // With UPI off, an old UPI payee is asked for a bank account instead.
    setMethod(UPI_ENABLED ? (d?.method ?? 'upi') : 'bank');
    setUpiId(d?.upiId ?? '');
    setAccountName(d?.accountName ?? '');
    setAccountNumber(d?.accountNumber ?? '');
    setAccountNumber2(d?.accountNumber ?? '');
    setIfsc(d?.ifsc ?? '');
    setBankName(d?.bankName ?? '');
    setQrKey(d?.qrKey ?? '');
    setQrUri(d?.qrUrl ?? '');
    setDetailsError('');
    setWrongField(null);
    setEditing(true);
  };

  /** Picks the driver's own UPI QR screenshot and uploads it straight away. */
  const pickQr = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || result.assets.length === 0) return;
    const asset = result.assets[0];
    setBusy(true);
    setDetailsError('');
    try {
      const key = await WithdrawRepository.uploadQr(asset.uri, asset.mimeType ?? 'image/jpeg');
      setQrKey(key);
      setQrUri(asset.uri);
    } catch {
      setDetailsError(Strings.withdrawQrFailed);
    } finally {
      setBusy(false);
    }
  };

  const saveDetails = async () => {
    setDetailsError('');
    setWrongField(null);
    if (method === 'upi' && !upiId.trim() && !qrKey) {
      setDetailsError(Strings.withdrawUpiOrQr);
      return;
    }
    const body: PayoutDetails =
      method === 'upi'
        ? { method, upiId: upiId.trim(), qrKey }
        : {
            method,
            accountName: accountName.trim(),
            accountNumber: toAsciiDigits(accountNumber).replace(/\s+/g, ''),
            ifsc: ifsc.trim().toUpperCase(),
            bankName: bankName.trim(),
          };
    if (method === 'bank' && body.accountNumber !== toAsciiDigits(accountNumber2).replace(/\s+/g, '')) {
      setDetailsError(Strings.withdrawAccountMismatch);
      return;
    }
    setBusy(true);
    // A QR picture alone is not checked: the plain loader is enough then.
    setChecking(method === 'bank' ? 'bank' : body.upiId ? 'upi' : null);
    try {
      // The server checks the account with the bank before saving it.
      const raw = await WithdrawRepository.savePayoutDetails(body);
      setChecking(null);
      const check = parsePayoutDetails(raw?.data)?.verification;
      setEditing(false);
      setNotice(
        check?.status === 'verified'
          ? Strings.withdrawSavedVerified.replace('{name}', check.nameAtBank || body.accountName || '')
          : Strings.withdrawDetailsSaved,
      );
      await load();
    } catch (e) {
      const wrong = WRONG_FIELDS[(e as AppException)?.code ?? ''];
      if (wrong) {
        setWrongField({ fields: wrong.fields, text: wrong.text() });
        setDetailsError(Strings.withdrawFixRedField);
      } else {
        setDetailsError(
          (e as AppException)?.code === 'too_many_checks'
            ? Strings.withdrawTooManyChecks
            : (e as AppException)?.code === 'payout_change_limit'
              ? Strings.withdrawNoChangesLeft
              : (e as Error)?.message || Strings.withdrawLoadFailed,
        );
      }
    } finally {
      setChecking(null);
      setBusy(false);
    }
  };

  const freeTrips = (data?.trips ?? []).filter((t) => t.withdrawStatus === 'available');
  const pickedTrips = freeTrips.filter((t) => picked.has(t.tripId));
  const tripsTotal = pickedTrips.reduce((sum, t) => sum + t.amount, 0);
  const typedAmount = Number(toAsciiDigits(amount).replace(/[^\d]/g, '')) || 0;
  /** What this request asks for: the typed amount, or the chosen trips' total. */
  const amountValue = mode === 'trips' ? tripsTotal : typedAmount;

  const toggleTrip = (id: string) => {
    setAmountError('');
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** What is wrong with the amount, or '' when it can be sent. */
  const checkAmount = (): string => {
    if (!data) return '';
    if (!data.payoutDetails) return Strings.withdrawNeedDetails;
    if (data.available < data.minAmount) return Strings.withdrawNothing;
    if (mode === 'trips' && pickedTrips.length === 0) return Strings.withdrawTripsPick;
    if (amountValue < data.minAmount) return Strings.withdrawTooLow.replace('{min}', formatRupees(data.minAmount));
    if (amountValue > data.available) return Strings.withdrawTooHigh.replace('{max}', formatRupees(data.available));
    return '';
  };

  const askWithdraw = () => {
    const problem = checkAmount();
    setAmountError(problem);
    if (!problem) setConfirmOpen(true);
  };

  const sendWithdraw = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setAmountError('');
    try {
      await WithdrawRepository.request(amountValue, mode === 'trips' ? pickedTrips.map((t) => t.tripId) : undefined);
      setAmount('');
      setPicked(new Set());
      setNotice(Strings.withdrawDone.replace('{day}', dayLabel(data?.nextPayoutDateIso)));
      await load();
    } catch (e) {
      setAmountError(
        (e as AppException)?.code === 'payout_not_verified'
          ? Strings.withdrawNeedVerified
          : (e as Error)?.message || Strings.withdrawLoadFailed,
      );
    } finally {
      setBusy(false);
    }
  };

  const cancelPending = async () => {
    const id = data?.pending?.id;
    setCancelOpen(false);
    if (!id) return;
    setBusy(true);
    try {
      await WithdrawRepository.cancel(id);
      await load();
    } catch (e) {
      setNotice((e as Error)?.message || Strings.withdrawLoadFailed);
    } finally {
      setBusy(false);
    }
  };

  const pending = data?.pending;
  // Part paid: some money has been sent already, the rest is still to come.
  const partPaid = pending?.status === 'partial';
  const nextDay = dayLabel(data?.nextPayoutDateIso);

  return (
    <View style={styles.screen}>
      <AppBar title={Strings.withdrawTitle} leading="back" onLeadingPress={() => router.back()} />

      {loading ? (
        <View style={styles.center}>
          <TruckLoader />
        </View>
      ) : (
        <KeyboardAwareScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={() => void load()} colors={[AppColors.primary]} />
          }
        >
          {failed && !data ? <Text style={styles.failed}>{Strings.withdrawLoadFailed}</Text> : null}

          {notice ? (
            <Pressable onPress={() => setNotice('')} style={styles.notice}>
              <MaterialCommunityIcons name="check-circle-outline" size={20} color={AppColors.success500} />
              <Text style={styles.noticeText}>{notice}</Text>
            </Pressable>
          ) : null}

          {/* What can be withdrawn, and when it is paid. */}
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <View style={styles.cardIcon}>
                <MaterialCommunityIcons name="wallet-outline" size={22} color={AppColors.white} />
              </View>
              <Text style={styles.cardLabel}>{Strings.withdrawAvailable}</Text>
            </View>
            <Text style={styles.cardAmount}>{`₹${formatRupees(data?.available ?? 0)}`}</Text>
            {/* Wallet balance, and what an open request holds back from it. */}
            {data && data.balance !== data.available ? (
              <View style={styles.cardStats}>
                <View style={styles.cardStat}>
                  <Text style={styles.cardStatLabel}>{Strings.withdrawBalance}</Text>
                  <Text style={styles.cardStatValue}>{`₹${formatRupees(data.balance)}`}</Text>
                </View>
                <View style={styles.cardStatDivider} />
                <View style={styles.cardStat}>
                  <Text style={styles.cardStatLabel}>{Strings.withdrawOnHold}</Text>
                  <Text style={styles.cardStatValue}>{`₹${formatRupees(Math.max(0, data.balance - data.available))}`}</Text>
                </View>
              </View>
            ) : null}
            <View style={styles.ruleRow}>
              <MaterialCommunityIcons name="calendar-clock" size={18} color={Primary.c200} />
              <Text style={styles.ruleText}>{payoutDayText(Strings.withdrawPayoutRule, data?.payoutWeekday ?? 2)}</Text>
            </View>
          </View>

          {/* A request still waiting for Tuesday, or part paid with the rest to come. */}
          {pending ? (
            <View style={[styles.pendingCard, partPaid && styles.partCard]}>
              <View style={styles.pendingHead}>
                <View style={[styles.pendingIcon, partPaid && styles.partIcon]}>
                  <MaterialCommunityIcons
                    name={partPaid ? 'progress-check' : 'timer-sand'}
                    size={20}
                    color={partPaid ? '#175CD3' : '#B54708'}
                  />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.pendingTitle, partPaid && styles.partTitle]}>
                    {partPaid ? Strings.withdrawPartialTitle : Strings.withdrawPendingTitle}
                  </Text>
                  <Text style={styles.pendingLabel}>{pending.label}</Text>
                </View>
                <Text style={[styles.pendingAmount, partPaid && styles.partTitle]}>
                  {`₹${formatRupees(partPaid ? pending.remainingAmount : pending.amount)}`}
                </Text>
              </View>

              {partPaid ? (
                <>
                  <ProgressBar value={(pending.paidAmount ?? 0) / Math.max(1, pending.amount)} />
                  <View style={styles.statRow}>
                    <Stat label={Strings.withdrawAskedLabel} value={pending.amount} />
                    <Stat label={Strings.withdrawReceivedLabel} value={pending.paidAmount ?? 0} tone="good" />
                    <Stat label={Strings.withdrawLeftLabel} value={pending.remainingAmount} tone="part" />
                  </View>
                </>
              ) : null}

              <Text style={styles.pendingBody}>
                {partPaid
                  ? Strings.withdrawPartialBody
                      .replace('{paid}', formatRupees(pending.paidAmount ?? 0))
                      .replace('{amount}', formatRupees(pending.amount))
                      .replace('{left}', formatRupees(pending.remainingAmount))
                  : Strings.withdrawPendingBody
                      .replace('{amount}', formatRupees(pending.amount))
                      .replace('{day}', dayLabel(pending.payoutDateIso))}
              </Text>
              {partPaid ? <PaymentLines item={pending} /> : null}
              {pending.payTo ? (
                <View style={styles.pendingPayTo}>
                  <MaterialCommunityIcons name="bank-outline" size={16} color={TextShade.c600} />
                  <Text style={styles.pendingSub}>{payToLine(pending.payTo)}</Text>
                </View>
              ) : null}
              <Pressable onPress={() => setCancelOpen(true)} disabled={busy} style={styles.pendingCancel}>
                <MaterialCommunityIcons name="close-circle-outline" size={16} color={AppColors.error500} />
                <Text style={styles.pendingCancelText}>
                  {partPaid ? Strings.withdrawCancelRest : Strings.withdrawCancelRequest}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Where the money goes. */}
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>{Strings.withdrawPayTo}</Text>
              {/* No Edit once the App Setting's change limit is used up. */}
              {data?.payoutDetails && !editing && data.changesLeft !== 0 ? (
                <Pressable onPress={startEdit} hitSlop={8}>
                  <Text style={styles.link}>{Strings.withdrawEdit}</Text>
                </Pressable>
              ) : null}
            </View>

            {!editing && data?.payoutDetails ? (
              <View style={styles.payTo}>
                <MaterialCommunityIcons
                  name={data.payoutDetails.method === 'upi' ? 'cellphone-check' : 'bank-outline'}
                  size={24}
                  color={AppColors.primary}
                />
                <View style={styles.payToMain}>
                  <Text style={styles.payToKind}>
                    {data.payoutDetails.method === 'upi' ? Strings.withdrawMethodUpi : Strings.withdrawMethodBank}
                  </Text>
                  <Text style={styles.payToValue}>
                    {data.payoutDetails.method === 'upi'
                      ? data.payoutDetails.upiId || Strings.withdrawQrOnFile
                      : `${data.payoutDetails.accountName ?? ''}\n${data.payoutDetails.accountNumber ?? ''} · ${data.payoutDetails.ifsc ?? ''}`}
                  </Text>
                </View>
                {data.payoutDetails.method === 'upi' && data.payoutDetails.qrUrl ? (
                  <Image source={{ uri: data.payoutDetails.qrUrl }} style={styles.qrThumb} />
                ) : null}
              </View>
            ) : null}
            {!editing && data?.payoutDetails ? <BankCheck details={data.payoutDetails} /> : null}
            {/* How many more times the bank account can be changed (App Setting). */}
            {data?.payoutDetails && data.changesLeft != null ? (
              <Text style={[styles.changesLeft, data.changesLeft === 0 && styles.changesNone]}>
                {data.changesLeft === 0
                  ? Strings.withdrawNoChangesLeft
                  : Strings.withdrawChangesLeft.replace('{n}', String(data.changesLeft))}
              </Text>
            ) : null}

            {editing ? (
              <View>
                {/* UPI off (UPI_ENABLED): no "UPI ID / Bank account" choice, bank only. */}
                {UPI_ENABLED ? (
                  <View style={styles.methodRow}>
                    {(['upi', 'bank'] as PayoutMethod[]).map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => setMethod(m)}
                        style={[styles.methodBtn, method === m && styles.methodBtnOn]}
                      >
                        <MaterialCommunityIcons
                          name={m === 'upi' ? 'cellphone-check' : 'bank-outline'}
                          size={18}
                          color={method === m ? AppColors.white : AppColors.primary}
                        />
                        <Text style={[styles.methodText, method === m && styles.methodTextOn]}>
                          {m === 'upi' ? Strings.withdrawMethodUpi : Strings.withdrawMethodBank}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {method === 'upi' ? (
                  <Field
                    label={Strings.withdrawUpiId}
                    value={upiId}
                    onChangeText={editField('upi', setUpiId)}
                    error={fieldError('upi')}
                    placeholder={Strings.withdrawUpiHint}
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                ) : null}
                {method === 'upi' ? (
                  <View style={styles.field}>
                    <Text style={styles.label}>{Strings.withdrawQrTitle}</Text>
                    <Text style={styles.qrHint}>{Strings.withdrawQrHint}</Text>
                    <View style={styles.qrRow}>
                      {qrUri ? <Image source={{ uri: qrUri }} style={styles.qrPreview} /> : null}
                      <View style={styles.qrButtons}>
                        <Pressable onPress={() => void pickQr()} disabled={busy} style={styles.qrBtn}>
                          <MaterialCommunityIcons name="qrcode-plus" size={20} color={AppColors.primary} />
                          <Text style={styles.qrBtnText}>
                            {qrUri ? Strings.withdrawQrChange : Strings.withdrawQrAdd}
                          </Text>
                        </Pressable>
                        {qrUri ? (
                          <Pressable
                            onPress={() => {
                              setQrKey('');
                              setQrUri('');
                            }}
                            disabled={busy}
                            style={styles.qrRemove}
                          >
                            <Text style={styles.qrRemoveText}>{Strings.withdrawQrRemove}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
                ) : (
                  <>
                    <Field
                      label={Strings.withdrawAccountName}
                      value={accountName}
                      onChangeText={editField('name', setAccountName)}
                      autoCapitalize="words"
                      error={fieldError('name')}
                    />
                    <Field
                      label={Strings.withdrawAccountNumber}
                      value={accountNumber}
                      onChangeText={editField('account', setAccountNumber)}
                      keyboardType="number-pad"
                      maxLength={18}
                      error={fieldError('account')}
                    />
                    <Field
                      label={Strings.withdrawAccountNumberAgain}
                      value={accountNumber2}
                      onChangeText={setAccountNumber2}
                      keyboardType="number-pad"
                      maxLength={18}
                    />
                    <Field
                      label={Strings.withdrawIfsc}
                      value={ifsc}
                      onChangeText={editField('ifsc', (v) => setIfsc(v.toUpperCase()))}
                      autoCapitalize="characters"
                      maxLength={11}
                      placeholder="SBIN0001234"
                      error={fieldError('ifsc')}
                    />
                    <Field
                      label={Strings.withdrawBankName}
                      value={bankName}
                      onChangeText={setBankName}
                      autoCapitalize="words"
                    />
                  </>
                )}

                {detailsError ? <Text style={styles.error}>{detailsError}</Text> : null}

                <View style={styles.formButtons}>
                  {data?.payoutDetails ? (
                    <Pressable onPress={() => setEditing(false)} disabled={busy} style={styles.secondaryBtn}>
                      <Text style={styles.secondaryText}>{Strings.withdrawCancelEdit}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => void saveDetails()}
                    disabled={busy}
                    style={[styles.primaryBtn, busy && styles.disabled]}
                  >
                    <Text style={styles.primaryText}>{Strings.withdrawSaveDetails}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>

          {/* How much. Hidden while a request waits: one at a time. */}
          {!pending && data?.payoutDetails && !editing ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{Strings.withdrawAmount}</Text>
              {/* Trip-wise withdraw off (TRIP_WITHDRAW_ENABLED): amount only. */}
              {TRIP_WITHDRAW_ENABLED ? (
                <View style={styles.methodRow}>
                  {(['amount', 'trips'] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => {
                        setMode(m);
                        setAmountError('');
                      }}
                      style={[styles.methodBtn, mode === m && styles.methodBtnOn]}
                    >
                      <MaterialCommunityIcons
                        name={m === 'amount' ? 'cash-edit' : 'truck-check-outline'}
                        size={18}
                        color={mode === m ? AppColors.white : AppColors.primary}
                      />
                      <Text style={[styles.methodText, mode === m && styles.methodTextOn]}>
                        {m === 'amount' ? Strings.withdrawByAmount : Strings.withdrawByTrip}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {mode === 'amount' ? (
                <View style={[styles.amountRow, styles.modeBody, amountError ? styles.inputError : null]}>
                  <Text style={styles.rupee}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={amount}
                    onChangeText={(v) => {
                      setAmount(toAsciiDigits(v).replace(/[^\d]/g, '').slice(0, 7));
                      setAmountError('');
                    }}
                    keyboardType="number-pad"
                    placeholder={Strings.withdrawMinHint.replace('{min}', formatRupees(data.minAmount))}
                    placeholderTextColor={TextShade.c400}
                  />
                  {data.available > 0 ? (
                    <Pressable onPress={() => setAmount(String(Math.floor(data.available)))} style={styles.allBtn}>
                      <Text style={styles.allText}>{Strings.withdrawAll}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={styles.modeBody}>
                  {(data.trips ?? []).length === 0 ? (
                    <Text style={styles.empty}>{Strings.withdrawTripsNone}</Text>
                  ) : (
                    <>
                      <Text style={styles.hint}>{Strings.withdrawTripsHint}</Text>
                      {(data.trips ?? []).map((t) => (
                        <TripPick
                          key={t.tripId}
                          trip={t}
                          checked={picked.has(t.tripId)}
                          onPress={() => toggleTrip(t.tripId)}
                        />
                      ))}
                      <View style={styles.tripsTotal}>
                        <Text style={styles.tripsTotalLabel}>
                          {`${Strings.withdrawTripsTotal} · ${Strings.withdrawTripsSelected.replace('{count}', String(pickedTrips.length))}`}
                        </Text>
                        <Text style={styles.tripsTotalValue}>{formatRupees(tripsTotal)}</Text>
                      </View>
                    </>
                  )}
                </View>
              )}
              {amountError ? <Text style={styles.error}>{amountError}</Text> : null}
              {nextDay ? <Text style={styles.hint}>{Strings.withdrawNextPayout.replace('{day}', nextDay)}</Text> : null}
              <Pressable
                onPress={askWithdraw}
                disabled={busy || data.available <= 0}
                style={[styles.primaryBtn, styles.withdrawBtn, (busy || data.available <= 0) && styles.disabled]}
              >
                <MaterialCommunityIcons name="bank-transfer-out" size={20} color={AppColors.white} />
                <Text style={styles.primaryText}>{Strings.withdrawButton}</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Every request, newest first. */}
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>{Strings.withdrawHistory}</Text>
              {(data?.history ?? []).length ? (
                <Text style={styles.histCount}>
                  {Strings.withdrawRequestsCount.replace('{n}', String(data?.history.length ?? 0))}
                </Text>
              ) : null}
            </View>
            {(data?.history ?? []).length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="bank-transfer-out" size={36} color={TextShade.c400} />
                <Text style={styles.empty}>{Strings.withdrawNoHistory}</Text>
              </View>
            ) : (
              <>
                {/* Everything received so far, every payment counted. */}
                <View style={styles.receivedBox}>
                  <MaterialCommunityIcons name="check-decagram" size={22} color={AppColors.success500} />
                  <Text style={styles.receivedLabel}>{Strings.withdrawTotalReceived}</Text>
                  <Text style={styles.receivedValue}>
                    {`₹${formatRupees(
                      (data?.history ?? []).reduce((sum, r) => sum + (r.paidAmount ?? (r.status === 'paid' ? r.amount : 0)), 0),
                    )}`}
                  </Text>
                </View>
                {(data?.history ?? []).map((r) => (
                  <HistoryRow key={r.id} item={r} />
                ))}
              </>
            )}
          </View>
        </KeyboardAwareScrollView>
      )}

      {checking ? <BankChecking kind={checking} /> : busy ? <TruckLoader fill veil /> : null}

      <ActionConfirmDialog
        visible={confirmOpen}
        tone="primary"
        icon="bank-transfer-out"
        title={Strings.withdrawConfirmTitle.replace('{amount}', formatRupees(amountValue))}
        message={Strings.withdrawConfirmBody.replace('{to}', payToLine(data?.payoutDetails)).replace('{day}', nextDay)}
        details={
          mode === 'trips' && pickedTrips.length
            ? [
                Strings.withdrawForTrips.replace(
                  '{trips}',
                  pickedTrips.map((t) => `#${t.driverTripNumber ?? ''}`).join(', '),
                ),
              ]
            : undefined
        }
        confirmLabel={Strings.withdrawConfirmYes}
        cancelLabel={Strings.withdrawConfirmNo}
        onConfirm={() => void sendWithdraw()}
        onCancel={() => setConfirmOpen(false)}
      />

      <ActionConfirmDialog
        visible={cancelOpen}
        tone="danger"
        icon="close-circle-outline"
        title={partPaid ? Strings.withdrawCancelRestAskTitle : Strings.withdrawCancelAskTitle}
        message={
          partPaid
            ? Strings.withdrawCancelRestAskBody
                .replace('{paid}', formatRupees(pending?.paidAmount ?? 0))
                .replace('{left}', formatRupees(pending?.remainingAmount ?? 0))
            : Strings.withdrawCancelAskBody.replace('{amount}', formatRupees(pending?.amount ?? 0))
        }
        confirmLabel={Strings.withdrawCancelYes}
        cancelLabel={Strings.withdrawConfirmNo}
        onConfirm={() => void cancelPending()}
        onCancel={() => setCancelOpen(false)}
      />
    </View>
  );
}

type WrongField = 'name' | 'account' | 'ifsc' | 'upi';

/** The server's `code` for a wrong detail (driverWithdraw.service WRONG_FIELD) -> the field and its words. */
const WRONG_FIELDS: Record<string, { fields: WrongField[]; text: () => string }> = {
  holder_name_wrong: {
    fields: ['name'],
    text: () => Strings.withdrawHolderNameWrong,
  },
  account_number_wrong: {
    fields: ['account'],
    text: () => Strings.withdrawAccountNumberWrong,
  },
  account_closed: {
    fields: ['account'],
    text: () => Strings.withdrawAccountClosed,
  },
  ifsc_wrong: { fields: ['ifsc'], text: () => Strings.withdrawIfscWrong },
  upi_wrong: { fields: ['upi'], text: () => Strings.withdrawUpiWrong },
  // The bank would not confirm the pair: either can be wrong.
  account_not_confirmed: {
    fields: ['account', 'ifsc'],
    text: () => Strings.withdrawAccountNotConfirmed,
  },
};

/** While the bank checks the details being saved (a few seconds). */
function BankChecking({ kind }: { kind: 'bank' | 'upi' }) {
  const steps =
    kind === 'bank' ? [Strings.withdrawCheckingAccount, Strings.withdrawCheckingIfsc] : [Strings.withdrawCheckingUpi];
  return (
    <View style={styles.checkingBackdrop} pointerEvents="auto">
      <View style={styles.checkingCard} accessibilityRole="progressbar" accessibilityLabel={steps.join(' ')}>
        <TruckLoader size={96} />
        <Text style={styles.checkingTitle}>
          {kind === 'bank' ? Strings.withdrawCheckingTitle : Strings.withdrawCheckingUpiTitle}
        </Text>
        {steps.map((step) => (
          <View key={step} style={styles.checkingStep}>
            <MaterialCommunityIcons name="progress-check" size={18} color={AppColors.primary} />
            <Text style={styles.checkingStepText}>{step}</Text>
          </View>
        ))}
        <Text style={styles.checkingWait}>{Strings.withdrawCheckingWait}</Text>
      </View>
    </View>
  );
}

/** Under "Pay to": what the bank said about the saved account. */
function BankCheck({ details }: { details: PayoutDetails }) {
  const check = details.verification;
  // A QR picture alone cannot be checked: say nothing.
  if (!check && details.method === 'upi' && !details.upiId) return null;
  const status = check?.status ?? 'unverified';
  const look =
    status === 'verified'
      ? {
          icon: 'check-decagram' as const,
          color: AppColors.success500,
          bg: AppColors.success50,
          text: Strings.withdrawCheckVerified,
        }
      : status === 'name_partial' || status === 'name_mismatch'
        ? {
            icon: 'alert-circle-outline' as const,
            color: '#B54708',
            bg: tc('#FFFAEB'),
            text: Strings.withdrawCheckNameDiffers,
          }
        : {
            icon: 'clock-outline' as const,
            color: TextShade.c600,
            bg: TextShade.c100,
            text: Strings.withdrawCheckPending,
          };
  return (
    <View style={[styles.check, { backgroundColor: look.bg }]}>
      <MaterialCommunityIcons name={look.icon} size={18} color={look.color} />
      <View style={styles.checkMain}>
        <Text style={[styles.checkTitle, { color: look.color }]}>{look.text}</Text>
        {check?.nameAtBank ? (
          <Text style={styles.checkSub}>
            {Strings.withdrawCheckBankName.replace('{name}', check.nameAtBank)}
            {check.bankName ? ` · ${check.bankName}` : ''}
          </Text>
        ) : null}
        {status === 'name_partial' || status === 'name_mismatch' ? (
          <Text style={styles.checkSub}>{Strings.withdrawCheckNameHint}</Text>
        ) : null}
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize = 'none',
  maxLength,
  error,
}: {
  label: string;
  /** Shown in red under the box, which turns red too ('' = red box only). */
  error?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad' | 'email-address';
  autoCapitalize?: 'none' | 'words' | 'characters';
  maxLength?: number;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputRow, error !== undefined ? styles.inputError : null]}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={TextShade.c400}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          maxLength={maxLength}
        />
        {error !== undefined ? (
          <MaterialCommunityIcons name="alert-circle" size={20} color={AppColors.error500} />
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** One delivered trip in "Choose trips": tick it to withdraw what it earned. */
function TripPick({ trip, checked, onPress }: { trip: WithdrawTrip; checked: boolean; onPress: () => void }) {
  const free = trip.withdrawStatus === 'available';
  const route = [trip.pickup, trip.delivery].filter(Boolean).join(' → ');
  return (
    <Pressable
      onPress={onPress}
      disabled={!free}
      style={[styles.tripRow, checked && styles.tripRowOn, !free && styles.tripRowUsed]}
    >
      <MaterialCommunityIcons
        name={!free ? 'lock-outline' : checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={!free ? TextShade.c400 : AppColors.primary}
      />
      <View style={styles.tripMain}>
        <Text style={styles.tripTitle}>
          {`${Strings.trip}: #${trip.driverTripNumber ?? ''}`}
          {trip.orderNumber ? `  ·  ${trip.orderNumber}` : ''}
        </Text>
        {route ? (
          <Text style={styles.histSub} numberOfLines={1}>
            {route}
          </Text>
        ) : null}
        {trip.deliveredAt ? <Text style={styles.histSub}>{trip.deliveredAt}</Text> : null}
        {!free ? (
          <Text style={styles.tripUsed}>
            {(trip.withdrawStatus === 'paid' ? Strings.withdrawTripPaid : Strings.withdrawTripInRequest).replace(
              '{label}',
              trip.withdrawLabel ?? '',
            )}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.tripAmount, !free && styles.tripAmountUsed]}>{formatRupees(trip.amount)}</Text>
    </Pressable>
  );
}

/** A thin bar: how much of the request has been paid. */
function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct}%` }]} />
    </View>
  );
}

/** One "Asked ₹500" figure under the bar. */
function Stat({ label, value, tone }: { label: string; value: number; tone?: 'good' | 'part' }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone === 'good' && styles.statGood, tone === 'part' && styles.histPart]}>
        {`₹${formatRupees(value)}`}
      </Text>
    </View>
  );
}

/** Every payment on a request: "1. ₹500 paid 15 Dec · UTR 1234". */
function PaymentLines({ item, always }: { item: WithdrawRequest; always?: boolean }) {
  if (!item.payments.length) return null;
  if (!always && item.payments.length < 2 && item.status !== 'partial') return null;
  return (
    <View style={styles.payLines}>
      {item.payments.map((p, i) => (
        <View key={i} style={styles.payLine}>
          <MaterialCommunityIcons name="check-circle" size={16} color={AppColors.success500} />
          <View style={styles.flex1}>
            <Text style={styles.payLineText}>
              {Strings.withdrawPaymentLine
                .replace('{n}', String(i + 1))
                .replace('{amount}', formatRupees(p.amount))
                .replace('{date}', p.paidAt ?? '')
                .trim()}
            </Text>
            {p.utr ? <Text style={styles.histSub}>{Strings.withdrawUtr.replace('{utr}', p.utr)}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const STATUS_ICON: Record<WithdrawStatus, keyof typeof MaterialCommunityIcons.glyphMap> = {
  pending: 'timer-sand',
  partial: 'progress-check',
  paid: 'check-circle-outline',
  rejected: 'close-circle-outline',
  cancelled: 'cancel',
};

/**
 * One request in "Your withdrawals": status icon, amount, number and date,
 * the status chip; a part-paid one also shows how much came. Tap for the
 * details (each payment with its UTR, where it was sent, the reason).
 */
function HistoryRow({ item }: { item: WithdrawRequest }) {
  const [open, setOpen] = useState(false);
  const look = STATUS_LOOK()[item.status];
  const partPaid = item.status === 'partial';
  const paid = item.paidAmount ?? (item.status === 'paid' ? item.amount : 0);
  // The big figure: what came for a paid one, what was asked otherwise.
  const shown = item.status === 'paid' ? paid : item.amount;
  const showParts = partPaid || item.restClosed || (item.status === 'paid' && paid !== item.amount);
  const faded = item.status === 'cancelled' || item.status === 'rejected';
  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      style={({ pressed }) => [styles.histCard, pressed && styles.histPressed]}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
    >
      <View style={styles.histHead}>
        <View style={[styles.histIcon, { backgroundColor: look.bg }]}>
          <MaterialCommunityIcons name={STATUS_ICON[item.status]} size={20} color={look.color} />
        </View>
        <View style={styles.histMain}>
          <Text style={[styles.histTitle, faded && styles.histFaded]}>{`₹${formatRupees(shown)}`}</Text>
          <Text style={styles.histSub} numberOfLines={1}>
            {[item.label, item.requestedAt].filter(Boolean).join('  ·  ')}
          </Text>
        </View>
        <View style={styles.histRight}>
          <View style={[styles.chip, { backgroundColor: look.bg }]}>
            <Text style={[styles.chipText, { color: look.color }]}>{look.text()}</Text>
          </View>
          <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={TextShade.c400} />
        </View>
      </View>

      {showParts ? (
        <View style={styles.histParts}>
          <ProgressBar value={paid / Math.max(1, item.amount)} />
          <Text style={[styles.histSub, partPaid && styles.histPart]}>
            {Strings.withdrawPaidOfAsked.replace('{paid}', formatRupees(paid)).replace('{amount}', formatRupees(item.amount))}
            {partPaid ? `  ·  ${Strings.withdrawLeftLabel} ₹${formatRupees(item.remainingAmount)}` : ''}
          </Text>
        </View>
      ) : null}
      {item.status === 'pending' && item.payoutDateIso ? (
        <Text style={[styles.histSub, styles.histDue]}>{Strings.withdrawDueOn.replace('{day}', dayLabel(item.payoutDateIso))}</Text>
      ) : null}
      {item.status === 'rejected' && item.rejectReason ? (
        <Text style={[styles.histSub, styles.histReason]}>{Strings.withdrawReason.replace('{reason}', item.rejectReason)}</Text>
      ) : null}

      {open ? (
        <View style={styles.histDetails}>
          {item.status === 'paid' && item.restClosed ? (
            <Text style={styles.histSub}>
              {Strings.withdrawRestNotSent.replace('{left}', formatRupees(Math.max(0, item.amount - paid)))}
            </Text>
          ) : null}
          {item.restClosed && item.rejectReason ? (
            <Text style={[styles.histSub, styles.histReason]}>{Strings.withdrawReason.replace('{reason}', item.rejectReason)}</Text>
          ) : null}
          {item.kind === 'trips' && item.trips.length ? (
            <Text style={styles.histSub}>
              {Strings.withdrawForTrips.replace('{trips}', item.trips.map((t) => `#${t.driverTripNumber ?? ''}`).join(', '))}
            </Text>
          ) : null}
          <PaymentLines item={item} always />
          {item.payTo ? (
            <View style={styles.histPayTo}>
              <MaterialCommunityIcons name="bank-outline" size={16} color={TextShade.c600} />
              <Text style={styles.histPayToText}>
                <Text style={styles.histPayToLabel}>{`${Strings.withdrawSentTo}: `}</Text>
                {payToLine(item.payTo).split('\n').join('  ·  ')}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: AppColors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16 },
  failed: {
    ...Typography.body2.regular,
    color: AppColors.error500,
    textAlign: 'center',
    marginBottom: 12,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    marginBottom: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.success300,
    backgroundColor: AppColors.success50,
  },
  noticeText: {
    ...Typography.body2.semiBold,
    color: AppColors.success500,
    flex: 1,
  },

  card: { borderRadius: 18, padding: 20, backgroundColor: AppColors.primary },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  cardLabel: { ...Typography.body2.regular, color: Primary.c200 },
  cardAmount: {
    ...Typography.h1.extraBold,
    color: AppColors.white,
    marginTop: 10,
  },
  cardStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  cardStat: { flex: 1 },
  cardStatDivider: { width: 1, alignSelf: 'stretch', marginHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.25)' },
  cardStatLabel: { ...Typography.caption.regular, color: Primary.c200 },
  cardStatValue: { ...Typography.subtitle2.extraBold, color: AppColors.white, marginTop: 2 },
  qrThumb: {
    width: 56,
    height: 56,
    borderRadius: 6,
    backgroundColor: AppColors.white,
  },
  qrHint: {
    ...Typography.caption.regular,
    color: TextShade.c700,
    marginBottom: 8,
  },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qrPreview: {
    width: 110,
    height: 110,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: TextShade.c200,
  },
  qrButtons: { flex: 1, gap: 8 },
  qrBtn: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: AppColors.primary,
    backgroundColor: Primary.c100,
  },
  qrBtnText: { ...Typography.button2.extraBold, color: AppColors.primary },
  qrRemove: { alignSelf: 'flex-start', paddingVertical: 4 },
  qrRemoveText: { ...Typography.button2.extraBold, color: AppColors.error500 },
  modeBody: { marginTop: 12 },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TextShade.c200,
  },
  tripRowOn: { borderColor: AppColors.primary, backgroundColor: Primary.c100 },
  tripRowUsed: { opacity: 0.6 },
  tripMain: { flex: 1 },
  tripTitle: { ...Typography.body2.bold, color: AppColors.text },
  tripUsed: { ...Typography.caption.semiBold, color: '#B54708', marginTop: 2 },
  tripAmount: {
    ...Typography.subtitle2.extraBold,
    color: AppColors.success500,
  },
  tripAmountUsed: { color: TextShade.c500 },
  tripsTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: AppColors.success50,
  },
  tripsTotalLabel: { ...Typography.body2.bold, color: AppColors.text },
  tripsTotalValue: { ...Typography.h4.extraBold, color: AppColors.success500 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 14,
  },
  ruleText: { ...Typography.caption.regular, color: Primary.c200, flex: 1 },

  pendingCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tc('#FEDF89'),
    backgroundColor: tc('#FFFAEB'),
  },
  pendingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tc('#FEF0C7'),
  },
  partIcon: { backgroundColor: tc('#D1E9FF') },
  pendingLabel: { ...Typography.caption.regular, color: TextShade.c600, marginTop: 1 },
  pendingAmount: { ...Typography.h4.extraBold, color: '#B54708' },
  pendingPayTo: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10 },
  flex1: { flex: 1 },
  partCard: { backgroundColor: tc('#EFF8FF'), borderColor: tc('#B2DDFF') },
  partTitle: { color: '#175CD3' },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    marginTop: 12,
    overflow: 'hidden',
    backgroundColor: TextShade.c200,
  },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: '#2E90FA' },
  statRow: { flexDirection: 'row', marginTop: 10, gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: AppColors.white,
  },
  statLabel: { ...Typography.caption.regular, color: TextShade.c600 },
  statValue: { ...Typography.subtitle2.extraBold, color: AppColors.text, marginTop: 2 },
  statGood: { color: AppColors.success500 },
  payLines: { marginTop: 10, gap: 6 },
  payLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  payLineText: { ...Typography.body2.bold, color: AppColors.text },
  histPart: { color: '#175CD3', fontWeight: '700' },
  pendingTitle: { ...Typography.subtitle2.extraBold, color: '#B54708' },
  pendingBody: {
    ...Typography.body1.bold,
    color: AppColors.text,
    marginTop: 6,
  },
  pendingSub: {
    ...Typography.body2.regular,
    color: TextShade.c700,
    marginTop: 2,
  },
  pendingCancel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: tc('#FDA29B'),
    backgroundColor: AppColors.white,
  },
  pendingCancelText: {
    ...Typography.caption.extraBold,
    color: AppColors.error500,
  },

  section: { marginTop: 22 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...Typography.subtitle2.extraBold,
    color: AppColors.text,
    marginBottom: 10,
  },
  link: {
    ...Typography.button2.extraBold,
    color: AppColors.primary,
    marginBottom: 10,
  },

  payTo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: Primary.c100,
  },
  payToMain: { flex: 1 },
  check: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  checkMain: { flex: 1 },
  changesLeft: { ...Typography.caption.regular, color: TextShade.c700, marginTop: 8 },
  changesNone: { color: AppColors.error600 },
  checkingBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  checkingCard: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    borderRadius: 20,
    backgroundColor: AppColors.white,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  checkingTitle: {
    ...Typography.body1.bold,
    color: AppColors.text,
    marginTop: 10,
    marginBottom: 8,
    textAlign: 'center',
  },
  checkingStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'stretch',
    paddingVertical: 4,
  },
  checkingStepText: {
    ...Typography.body2.semiBold,
    color: AppColors.text,
    flex: 1,
  },
  checkingWait: {
    ...Typography.caption.regular,
    color: TextShade.c600,
    marginTop: 10,
    textAlign: 'center',
  },
  checkTitle: { ...Typography.body2.semiBold },
  checkSub: {
    ...Typography.caption.regular,
    color: TextShade.c700,
    marginTop: 2,
  },
  payToKind: { ...Typography.caption.regular, color: TextShade.c700 },
  payToValue: { ...Typography.body1.bold, color: AppColors.text, marginTop: 2 },

  methodRow: { flexDirection: 'row', gap: 10 },
  methodBtn: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: AppColors.primary,
  },
  methodBtnOn: { backgroundColor: AppColors.primary },
  methodText: { ...Typography.button2.extraBold, color: AppColors.primary },
  methodTextOn: { color: AppColors.white },

  field: { marginTop: 14 },
  label: { ...Typography.body2.bold, color: AppColors.text, marginBottom: 6 },
  inputRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: TextShade.c200,
  },
  input: {
    flex: 1,
    padding: 0,
    ...Typography.body1.medium,
    color: AppColors.text,
  },
  inputError: { borderColor: AppColors.error500 },
  error: {
    ...Typography.caption.regular,
    color: AppColors.error600,
    marginTop: 6,
  },
  hint: { ...Typography.caption.regular, color: TextShade.c700, marginTop: 8 },

  formButtons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primaryBtn: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    gap: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primary,
  },
  primaryText: { ...Typography.button2.extraBold, color: AppColors.white },
  secondaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: AppColors.primary,
  },
  secondaryText: { ...Typography.button2.extraBold, color: AppColors.primary },
  disabled: { opacity: 0.5 },
  withdrawBtn: { flex: 0, marginTop: 16 },

  amountRow: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Primary.c300,
  },
  rupee: { ...Typography.h4.extraBold, color: AppColors.text, marginRight: 6 },
  amountInput: {
    flex: 1,
    padding: 0,
    ...Typography.h4.extraBold,
    color: AppColors.text,
  },
  allBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Primary.c100,
  },
  allText: { ...Typography.button2.extraBold, color: AppColors.primary },

  empty: { ...Typography.body2.regular, color: TextShade.c600 },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: TextShade.c200,
  },
  histCount: { ...Typography.caption.regular, color: TextShade.c600, marginBottom: 10 },
  receivedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    marginBottom: 10,
    borderRadius: 14,
    backgroundColor: AppColors.success50,
  },
  receivedLabel: { ...Typography.body2.bold, color: AppColors.text, flex: 1 },
  receivedValue: { ...Typography.subtitle1.extraBold, color: AppColors.success500 },
  histCard: {
    padding: 14,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TextShade.c200,
    backgroundColor: AppColors.white,
  },
  histPressed: { opacity: 0.85 },
  histHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  histIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histRight: { alignItems: 'flex-end', gap: 4 },
  histParts: { marginTop: 2 },
  histDue: { marginTop: 8 },
  histFaded: { color: TextShade.c600, textDecorationLine: 'line-through' },
  histDetails: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: TextShade.c200,
  },
  histPayTo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: TextShade.c100,
  },
  histPayToText: { ...Typography.caption.regular, color: TextShade.c700, flex: 1 },
  histPayToLabel: { ...Typography.caption.extraBold, color: TextShade.c700 },
  histMain: { flex: 1 },
  histTitle: { ...Typography.subtitle1.extraBold, color: AppColors.text },
  histSub: {
    ...Typography.caption.regular,
    color: TextShade.c600,
    marginTop: 2,
  },
  histReason: { color: AppColors.error500 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  chipText: { ...Typography.caption.extraBold },
}));
