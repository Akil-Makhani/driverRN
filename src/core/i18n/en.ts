/**
 * English copy — the source table. Hindi and Gujarati must provide every key
 * here; `Translations` makes a missing one a type error.
 *
 * Originally a 1:1 port of lib/utility/strings.dart.
 */
export const en = {
  rupeesSign: '₹',
  onDuty: 'ON DUTY',

  // Sidebar
  sideBarHome: 'Home',
  sideBarMyWallet: 'My Wallet',
  sideBarTripHistory: 'Trip History',
  sideBarProfile: 'Profile',
  sideBarDeleteAccount: 'Delete Account',
  sideBarPrivacyPolicy: 'Privacy Policy',
  deleteAccountConfirm:
    'We are sorry to see you go. Are you sure you want to delete your account? This action cannot be undone, and you will lose all your data associated with the account',
  logout: 'Logout',
  deleteAccount: 'Delete Account',
  // The delete-account popup (new — the Flutter app used a plain dialog).
  deleteAccountLabel: 'DELETE ACCOUNT',
  deleteAccountTitle: 'Are you sure?',
  deleteAccountAction: 'YES, DELETE',
  delete: 'Delete',
  areYouSureLogout: 'Are you sure you want to logout?',
  // The logout popup (new — the Flutter app used a plain dialog).
  logoutLabel: 'LOGOUT',
  logoutTitle: 'Are you sure?',
  logoutMessage:
    'You will be logged out of Tiles Drop Saathi and stop receiving new orders. Log in again with your mobile number any time.',
  logoutAction: 'YES, LOGOUT',

  // Network. The banner lines stay short: they sit over every screen.
  networkOfflineBanner: 'No internet connection',
  networkSlowBanner: 'Your network is slow',
  networkOfflineMessage: 'No internet connection. Check your mobile data or Wi-Fi and try again.',
  networkSlowMessage: 'Your network is slow, so this is taking too long. Please try again.',
  serverErrorMessage: 'The server is not responding right now. Please try again in a moment.',
  networkStartupTitle: 'Network problem',
  networkRetry: 'TRY AGAIN',

  // Confirm Load, when an added line repeats a product and size already on it.
  duplicateLoadItem: 'This product and size is already on the load. Choose another size.',

  // Reason asked for when a driver cancels a trip they accepted.
  cancelReasonPrompt: 'Why are you cancelling?',
  cancelReasonVehicle: 'Vehicle broke down',
  cancelReasonFar: 'Pickup is too far',
  cancelReasonCustomer: "Can't reach the customer",
  cancelReasonLoad: "Load won't fit my vehicle",
  cancelReasonEmergency: 'Personal emergency',
  cancelReasonOther: 'Other reason',
  cancelReasonPlaceholder: 'Write the reason',
  // Shown on a phone whose session ended because the number logged in elsewhere.
  sessionEndedTitle: 'Logged out',
  sessionEndedMessage:
    'Your number was logged in on another phone, so you have been logged out here. Log in again to use Tiles Drop Saathi on this phone.',

  // Wallet Screen
  totalBalance: 'Total Balance',
  recentTransactions: 'Recent Transactions',

  // Trip History Screen
  tripComplete: 'Trip Complete',
  statusComplete: 'Complete',
  statusInProcess: 'In Process',
  recentTripHistory: 'Recent Trips History',

  // Dashboard Screen
  kg: 'KG',
  truckNumber: 'Truck Number',
  lrNumber: 'LR Number',
  tripInProcess: 'Trip in process',
  accepted: 'ACCEPTED',
  vehicleThereStatus: 'VEHICLE THERE',
  inTransitStatus: 'IN TRANSIT',
  deliverAll: 'DELIVER ALL',
  acceptTrip: 'Accept Trip',
  noTripAssigned: 'No Trip\nAssigned',

  // Login Screen
  loginWelcomeMessage: 'Welcome to Tiles Drop',
  loginEnterMobile: 'Enter your mobile number to\ncontinue driver app.',
  mobileValidation: 'Please enter your 10 digit mobile number',
  login: 'LOG IN',
  commonCountryCode: '91',

  // OTP Screen
  verify: 'VERIFY',
  verifyMobile: 'Verify Mobile number',
  oneTimeString: 'One Time password (OTP) has been sent to ',
  pleaseEnterOtp: 'Please enter OTP',
  pleaseEnterCompleteOtp: 'Please enter complete OTP',
  resendOTPText: 'Resend OTP in ',
  resendOTP: 'Resend OTP',

  // Profile Screen
  mobileNumber: 'Mobile Number',
  aadharNumber: 'Aadhar Number',
  panNumber: 'Pan Number',

  // Notification Screen
  notification: 'Notifications',
  clearAll: 'CLEAR ALL',

  // Trip Details Screen
  acceptTripDesc: 'Accept this trip to continue working on the order',
  pickupOrder: 'Pickup order',
  pickupOrderDesc: 'Please reach the destination to continue the order',
  inTransit: 'In Transit',
  inTransitDesc:
    'Please confirm the loaded material and mark it as in transit.',
  inTransitDesc2:
    'On arrival at the delivery location, mark the trip reached',
  // After Mark Reached: at the drop, the goods still to hand over.
  reachedTitle: 'Reached delivery location',
  reachedDesc: 'Hand over the goods, then mark the trip delivered.',
  markReached: 'MARK REACHED',
  successfullyDelivered: 'Successfully delivered',
  successfullyDeliveredDesc: 'Order has beed successfully delivered.',
  // "Know more" sheet — the fuller explanation behind each status banner.
  knowMore: 'Know More',
  knowMoreAcceptTitle: 'Accept this trip',
  knowMoreAcceptBody:
    'This trip has been assigned to you. Review the pickup address, product and weight, then tap ACCEPT to take it on, or DECLINE to send it back to the office.\n\nOnce accepted, the trip stays on your dashboard until it is delivered.',
  knowMorePickupTitle: 'Reach the pickup point',
  knowMorePickupBody:
    'Drive to the pickup address shown under Order Details. Tap GET DIRECTION for turn-by-turn navigation from where you are.\n\nWhen you arrive, tap VEHICLE THERE so the office knows the vehicle is on site.',
  knowMoreLoadingTitle: 'Confirm what you loaded',
  knowMoreLoadingBody:
    'Tap CONFIRM LOADING and check every line against what actually went on the truck. Change the product, size, quantity or weight if it differs, and use Add Item for anything loaded that was not ordered.\n\nAdd the Majuri and Kataparchi charges if they apply, then confirm to mark the trip in transit.',
  knowMoreTransitTitle: 'On the way to delivery',
  knowMoreTransitBody:
    'The load is recorded and you are on the way. Upload the weight slip and invoice photos if you have not already.\n\nWhen you reach the delivery location, tap DELIVERED to close the trip.',
  knowMoreDeliveredTitle: 'Trip complete',
  knowMoreDeliveredBody:
    'This trip is delivered and counted towards your completed trips. No further action is needed.\n\nYou can still view it any time under Trip History.',
  gotIt: 'GOT IT',

  statusAccept: 'Accept',
  statusPickup: 'Pickup',
  statusInTransit: 'In Transit',
  statusDelivered: 'Delivered',
  mapYouAreHere: 'You are here',
  tripCancelledTitle: 'Trip Cancelled',
  orderCancelledTitle: 'Order Cancelled',
  cancelledByYouDesc: 'You cancelled this trip.',
  cancelledTripByOfficeDesc: 'The office cancelled this trip.',
  cancelledOrderByOfficeDesc: 'The office cancelled the whole order.',
  cancelledByCustomerDesc: 'The customer cancelled the order.',
  cancelReasonLine: 'Reason: {reason}',
  orderDetails: 'Order Details',
  productSize: 'Product & Size',
  product: 'Product',
  size: 'Size',
  quantity: 'Quantity',
  weight: 'Weight',
  tempoNumber: 'Tempo Number',
  companyDetails: 'Company Details',
  name: 'Name',
  total: 'Total',
  getDirection: 'GET DIRECTION',
  viewRoute: 'View Route',
  routeUnavailable: 'No address available for this trip yet.',
  addItem: 'Add Item',
  removeItem: 'Remove item',
  extraItem: 'EXTRA ITEM',
  selectProductFirst: 'Choose a product for every added item before confirming.',
  enterWeightFirst: 'Enter a weight for every added item before confirming.',
  selectProduct: 'Select product',
  selectSize: 'Select size',
  locationPermissionDenied:
    'Location access is needed to route from where you are. Enable it in Settings to use directions.',

  // Background-location prominent disclosure. Required by Google Play policy
  // before the OS permission prompt: the copy must name the data, say that
  // collection continues when the app is closed, and give the purpose. Reword
  // only with that requirement in mind.
  locationDisclosureTitle: 'Tiles Drop Saathi collects location in the background',
  locationDisclosureBody:
    'Tiles Drop Saathi collects your location data while you are on duty or carrying an order, including when the app is closed or not in use, so the office can follow your vehicle along its route and send you nearby orders.',
  locationDisclosureUsage:
    'While you carry an order, your live location is shared with that customer so they can see where their delivery is. Your route is also used to confirm trips you have completed and to help the office reach you if a trip needs support.',
  locationDisclosureControl:
    'Collection stops when you go off duty with no order in progress. You can turn it off at any time with the duty switch or in your phone settings.',
  locationDisclosureAccept: 'Allow',
  locationDisclosureDecline: 'Not now',
  vehicleThere: 'VEHICLE THERE',
  accept: 'Accept',
  decline: 'Decline',
  // Handing an accepted order back. Only offered before Vehicle There — after
  // that the server refuses it, so the wording says so up front.
  // Sentence case: this one is a menu row, not a button.
  cancelTripMenu: 'Cancel this trip',
  moreOptions: 'More options',
  cancelTripLabel: 'CANCEL TRIP',
  cancelTripTitle: 'Are you sure?',
  cancelTripBody:
    'The order goes back to all on-duty drivers and someone else can take it. '
    + 'You will not be able to cancel once you mark Vehicle There.',
  cancelTripConfirm: 'YES, CANCEL',
  cancelTripDismiss: 'KEEP TRIP',
  cancelTripFailed: 'Could not cancel this trip',
  // Cancel charge: the Tempo App Setting amount taken from the wallet when the
  // driver cancels a trip they had accepted. Shown in the Cancel Trip popup
  // before they confirm; {amount}, {now} and {after} are rupee figures.
  cancelPenaltyLabel: 'CANCEL PENALTY',
  cancelPenaltyBody: 'If you cancel this trip, a penalty of ₹{amount} will be taken from your wallet.',
  cancelPenaltyConfirm: 'PAY ₹{amount} & CANCEL',
  cancelPenaltyTaken: '₹{amount} penalty taken from your wallet for this cancel',
  cancelLimitLeft: 'You can cancel {left} more trip(s) {when} (limit {limit}).',
  cancelLimitLast: 'This is your last cancel {when} (limit {limit}). After this you cannot cancel a trip.',
  cancelLimitUsedUp: 'You have cancelled {used} trip(s) {when}, the limit. You cannot cancel another trip {when}.',
  cancelLimitDone: 'You have cancelled {used} trip(s) {when}. Now you can cancel only {left} more (limit {limit}).',
  cancelDoneTitle: 'Trip cancelled',
  cancelDoneMessage: 'This trip is cancelled and goes back to other drivers.',
  cancelLimitToday: 'today',
  cancelLimitMonth: 'this month',
  cancelLimitTotal: 'in total',
  // Customer cancelled after the driver accepted: what the driver was paid.
  cancelPayLabel: 'CANCEL PAY ADDED',
  cancelPayAccepted: 'The customer cancelled after you accepted. ₹{amount} has been added to your wallet for this trip.',
  cancelPayVehicleThere: 'The customer cancelled after you reached the pickup. ₹{amount} has been added to your wallet for this trip.',
  cancelPayEarning: 'Paid for the cancelled trip',
  walletCancelPayTitle: 'Customer cancelled – paid',
  walletCancelPayAccepted: 'Cancelled after you accepted',
  walletCancelPayVehicleThere: 'Cancelled after Vehicle There',
  tripCancelVoicePaid: '{amount} rupees have been added to your wallet.',
  cancelPayAdminAccepted: 'The office cancelled the order after you accepted. ₹{amount} has been added to your wallet for this trip.',
  cancelPayAdminVehicleThere: 'The office cancelled the order after you reached the pickup. ₹{amount} has been added to your wallet for this trip.',
  walletCancelPayAdminTitle: 'Office cancelled – paid',
  penaltyRefundedLabel: 'PENALTY REFUNDED',
  penaltyRefundedFull: 'The office refunded the full ₹{amount} penalty for this trip to your wallet.',
  penaltyRefundedPart: 'The office refunded ₹{amount} of the ₹{charge} penalty for this trip to your wallet.',
  cancelPenaltyAskTitle: '₹{amount} penalty will be charged',
  cancelPenaltyAskBody: 'Cancelling this trip takes a penalty of ₹{amount} from your wallet. Do you still want to cancel?',
  cancelChargeLoading: 'Checking the cancel charge…',
  cancelChargeLine: 'Penalty ₹{amount}',
  cancelChargeNone: 'No cancel charge for this trip.',
  cancelChargeBalance: 'Wallet: ₹{now}  →  ₹{after} after cancelling',
  cancelChargeBelowZero: 'Your wallet will go below zero. Your next trips will pay it back.',
  cancelChargeFailed: 'Could not check the cancel charge. Check your internet and try again.',
  cancelChargeTakenTitle: 'Trip cancelled',
  cancelChargeTaken: '₹{amount} for this cancel has been adjusted in your wallet. It will be covered from your next trips\' earnings.',
  cancelChargeTakenOk: 'OK, GOT IT',
  cancelNoticeChip: 'Trip cancelled',
  cancelNoticeTitle: 'You cancelled {used} trip(s) {when}!',
  cancelNoticeLeft: 'Now you can cancel only {left} more trip(s) {when}. Limit: {limit} {per}.',
  cancelNoticeUsedUp: 'Your cancel limit of {limit} {per} is used up. You cannot cancel another trip {when}.',
  cancelNoticeWarn: 'Cancelling accepted trips hurts your performance. Please cancel only when you must.',
  cancelNoticePerDay: 'per day',
  cancelNoticePerMonth: 'per month',
  cancelNoticePerTotal: 'in total',
  // Double-checks before each step forward. The office and the customer are
  // told the moment one lands, and none of them can be taken back from here.
  confirmNotYet: 'NOT YET',
  confirmVehicleThereLabel: 'VEHICLE THERE',
  confirmVehicleThereTitle: 'Are you sure?',
  confirmVehicleThereBody:
    'Confirm that the vehicle has reached the pickup location. The office and the customer will be told.',
  confirmVehicleThereAction: 'YES, REACHED',
  confirmInTransitLabel: 'IN TRANSIT',
  confirmInTransitTitle: 'Are you sure?',
  confirmInTransitBody:
    'Confirm that loading is complete and the vehicle is leaving for delivery. The loaded items cannot be changed after this.',
  confirmInTransitAction: 'YES, IN TRANSIT',
  confirmDeliveredLabel: 'DELIVERED',
  confirmDeliveredTitle: 'Are you sure?',
  confirmDeliveredBody:
    'Confirm that the goods have been delivered at the drop location. This completes your trip.',
  confirmDeliveredAction: 'YES, DELIVERED',
  confirmReachedLabel: 'REACHED',
  confirmReachedTitle: 'Are you sure?',
  confirmReachedBody:
    'Confirm that the vehicle has reached the delivery location. The office and the customer will be told.',
  confirmReachedAction: 'YES, REACHED',
  tripActionFailed: 'Could not update the trip',
  // Lorry Receipt card on the trip screen.
  lrDocumentTitle: 'Lorry Receipt (LR)',
  lrDocumentHint: 'Show this at the pickup and delivery if asked.',
  viewLr: 'VIEW LR',
  downloadLr: 'DOWNLOAD',
  downloadAgainLr: 'DOWNLOAD AGAIN',
  lrOpenFailed: 'Could not open the LR',
  lrDownloadFailed: 'Could not download the LR',
  shareLr: 'SHARE',
  lrShareFailed: 'Could not share the LR',
  lrSavedOnPhone: 'Saved on this phone — opens without internet.',
  lrDownloadedTitle: 'Downloaded successfully!',
  lrDownloadedToFolder: 'Saved in Downloads › Tiles Drop LR on your phone.',
  lrDownloadedInApp: 'Saved in the app. Open it any time from this trip.',
  lrOpen: 'OPEN',
  lrClose: 'CLOSE',
  lrDownloadedLabel: 'LR DOWNLOADED',
  lrRetry: 'TRY AGAIN',
  lrViewingSaved: 'Showing the copy saved on this phone',
  lrLoading: 'Loading LR…',
  lrNeedsAppUpdate: 'Install the latest version of the app to view and download the LR here.',
  sideBarCancelledTrips: 'Cancelled Trips',
  cancelledTripsEmpty: 'You have not cancelled any trips.',
  cancelledTripsSubtitle: 'Trips you handed back before Vehicle There',
  confirmLoading: 'CONFIRM LOADING',
  pickupLoading: 'Pickup Loading details',
  tripRoute: 'Route',
  routePickup: 'PICKUP',
  routeDrop: 'DROP',
  orderedLoad: 'Ordered load',
  loadedAtPickup: 'Loaded at pickup',
  tripPhotos: 'Trip photos',
  tripPhotosSent: 'Already sent to the office with this trip',
  noPhoto: 'No photo',
  contactsTitle: 'Contacts',
  pickupContact: 'Pickup contact',
  dropContact: 'Delivery contact',
  callAction: 'Call',
  noContactNumber: 'No number given',
  loadDetails: 'Load details',
  tabCustomerOrder: 'Customer order',
  tabLoadedByYou: 'Loaded by you',
  loadNotYetLoaded: 'Shows here after you confirm the load at pickup.',
  uploadPhoto: 'Upload Photo',
  weightSlip: 'WEIGHT SLIP',
  invoice: 'INVOICE',

  // Confirm Load Popup
  confirmLoad: 'Confirm Load',
  pickupLoad: 'PICKUP LOAD',
  customerLoad: 'Customer Load',

  // Confirm Delivery Popup (tempo): product and size are locked, qty and
  // weight are what was actually handed over.
  tripPhotosTitle: 'Photos (all required)',
  tripPhotosOptionalTitle: 'Photos (optional)',
  loadingPhoto: 'Loading photo',
  weightSlipPhoto: 'Weight slip',
  companyInvoicePhoto: 'Company invoice',
  deliveryPhoto: 'Delivery photo',
  proofOfDeliveryPhoto: 'Proof of delivery',
  addPhoto: 'Add photo',
  photoUploading: 'Uploading...',
  loadPhotosRequired: 'Add all 3 photos first: loading photo, weight slip and company invoice.',
  deliveryPhotosRequired: 'Add both photos first: delivery photo and proof of delivery.',
  waitForPhotoUpload: 'Wait for the photo to finish uploading.',
  tripPhotoPermission: 'Allow camera / photo access in Settings to add this photo.',
  tripPhotoUploadFailed: 'The photo could not be uploaded. Check your internet and try again.',
  tripPhotoSheetHint: 'The office sees this photo with the order',
  tripPhotoCameraHint: 'Open the camera and click a clear photo',
  tripPhotoGalleryHint: 'Pick one or more photos from your phone',
  tripPhotoRemoveHint: 'Then add the right photo again',
  tripPhotoAdded: 'Added',
  tripPhotoTapToChange: 'Tap a card to add more photos or see them',
  tripPhotosWord: 'photos',
  tripPhotoDone: 'Done',
  tripPhotoLimit: 'You can add up to 10 photos here. Remove one to add another.',
  tripPhotoTapToView: 'Tap a photo to see it full screen',
  tripPhotoRemoveThis: 'Remove this photo?',
  galleryTitle: 'Choose photos',
  galleryHint: 'tap to select',
  galleryLimited: 'Only some photos are shared with the app. Tap to allow more.',
  galleryNoAccess: 'Allow photo access to pick photos from your phone.',
  galleryOpenSettings: 'Open Settings',
  galleryEmpty: 'No photos on this phone yet. Use Take photo instead.',
  gallerySelected: 'selected',
  galleryAdd: 'Add',
  photoNoticeTitle: 'Photos are missing',
  photoNoticeUploadingTitle: 'Photo still uploading',
  photoNoticeMissing: 'Missing',
  photoNoticeAddNow: 'Add photo now',
  photoNoticeOk: 'OK',
  detailsCapacityTitle: 'Load range (KG)',
  detailsCapacityNote: 'You get the siren only for orders inside this range. Change it any time.',
  detailsCapacityRings: 'Orders that will ring you:',
  detailsMinLabel: 'Minimum',
  detailsMaxLabel: 'Maximum',
  locationDialogLabel: 'LOCATION',
  locationDialogStepPhone: 'Turn on Location on your phone',
  locationDialogStepApp: 'Allow location for Tiles Drop Saathi',
  locationDialogTurnOn: 'Turn on location',
  locationDialogLater: 'Not now',
  updateNowHint: 'Play Store will open. Tap Update there, then open the app again.',
  confirmDelivery: 'Confirm Delivery',
  deliveryCodeLabel: 'Customer delivery code',
  deliveryCodeHint: 'Ask the customer for the 6-digit code on their Tiles Drop app.',
  deliveryCodePlaceholder: '6-digit code',
  deliveryCodeRequired: 'Enter the 6-digit delivery code from the customer.',
  deliveryCodeChecking: 'Checking code...',
  deliveryCodeCheckFailed: 'Could not check the code. Check your internet and try again.',
  deliveryCodeWrong: 'Wrong delivery code. Ask the customer for the 6-digit code on their order. The order is NOT delivered.',
  deliveryCodeLocked: 'Too many wrong codes. Wait 10 minutes and try again.',
  deliveryCodeJustSent: 'A delivery code has just been sent to the customer. Ask them for it and enter it here.',
  codeNoticeLabel: 'FROM THE OFFICE',
  codeNoticeTitle: 'Delivery code',
  codeNoticeOrder: 'Order',
  codeNoticeTrip: 'Trip',
  codeNoticeHint: 'Enter this code when you mark the trip Delivered.',
  codeNoticeOpenTrip: 'Open trip',
  codeNoticeOk: 'OK',
  codeNoticeCopy: 'Copy code',
  codeNoticeCopied: 'Code copied successfully',
  loadedLoad: 'LOADED',
  deliveredLoad: 'DELIVERED',
  tiles: 'Tiles',
  majuriCharge: 'Majuri Charge',
  kataparchiCharge: 'Kataparchi Charge',
  cancel: 'CANCEL',
  confirm: 'CONFIRM',
  enterAmount: 'Enter Amount',
  // Registration Screen. New in the RN app: the Flutter build had no
  // self-registration flow, so unlike everything above there is no
  // strings.dart counterpart these have to match.
  // Sits above the REGISTER button under LOG IN, saying who that button is for.
  registerLoginHint: 'New driver? Register first — an admin has to approve you before you can log in.',
  registerCta: 'REGISTER',
  // The register screen's own mobile step, which is separate from the login
  // field on purpose: the two screens ask for the number for different reasons.
  registerMobileTitle: 'Driver Registration',
  registerMobileSubtitle: 'Enter your mobile number to start.\nWe will send you an OTP to verify it.',
  registerMobileLabel: 'Mobile Number',
  registerSendOtp: 'SEND OTP',
  registerHaveAccount: 'Already registered? Go back and log in.',
  registerTitle: 'Driver Registration',
  registerSubtitle: 'Only your vehicle number and tempo capacity are needed now. Everything else you can add later from the app.',
  registerDriverName: 'Driver Name',
  registerDriverNameHint: 'As printed on your licence',
  registerMobile: 'Mobile Number',
  registerMobileVerified: 'Verified with the OTP you just entered.',
  registerVehicleNumber: 'Vehicle Number',
  // Masked rather than a specimen number: a real-looking registration in the
  // box reads as a value already filled in, and a driver who takes it for one
  // submits somebody else's vehicle.
  registerVehicleHint: 'XXXXXXXXXX',
  registerLicenceNumber: 'Driver Licence Number',
  registerLicenceHint: 'XXXX XXXXXXXXXXX',
  registerDob: 'Date of Birth',
  registerDobHint: 'DD-MM-YYYY',
  // Sits above the form when it opens carrying a rejected registration's
  // details. Said here rather than in a popup: the reason is worth reading
  // while the fields it is about are on screen and being corrected.
  registerRejectedBanner:
    'Your last registration was not approved. Correct the details below and submit again.',
  registerSubmit: 'SUBMIT FOR APPROVAL',
  // The way past the form for a driver who does not have their papers to hand.
  // Their place in the queue is already taken by the OTP step, so this is a
  // "later", not a "never" — the waiting screen keeps asking for the rest.
  registerSkip: 'SKIP FOR NOW',
  registerSkipNote: 'Not ready yet? Skip this and come back later. An admin can approve you once your vehicle number and tempo capacity are in.',
  registerBackToLogin: 'Back to login',
  // The mobile verification is good for 15 minutes, which a driver waiting on
  // the two ULIP lookups can outlast. Said as a step, not a failure, because
  // the app takes them straight back to the OTP with the form still filled in.
  registerVerifyExpired:
    'Your mobile verification has expired. We are sending you a new OTP — your details are saved.',

  // Inline validation. These catch a typo before the round trip; ULIP
  // remains the authority on whether a number really exists.
  registerNameValidation: 'Please enter your full name',
  registerVehicleValidation: 'Enter a valid vehicle number, e.g. UP32KH0320',
  registerLicenceValidation: 'Enter a valid licence number, e.g. GJ18 20220001846',
  registerDobValidation: 'Enter your date of birth as DD-MM-YYYY, e.g. 12-05-1990',
  registerDobAgeValidation: 'A driver must be at least 18 years old',
  somethingWentWrong: 'Something went Wrong',

  // The panels that show back what the vahan / sarthi-driver lookups found.
  registerVehicleDetails: 'Vehicle Details',
  registerLicenceDetails: 'Licence Details',
  registerVerifying: 'Fetching details...',
  // A failed lookup no longer blocks the submit — the four document photos
  // stand in for it — so this reassures rather than stops the driver.
  registerVerifyFailed: 'Could not fetch details right now. You can still submit.',
  registerRetryLookup: 'TRY AGAIN',
  registerPhotosTitle: 'Document Photos',
  registerPhotosNote: 'Optional for now: you can add these later from the app. Make sure the text is clear and readable.',
  registerPhotoDlFront: 'Licence — Front',
  registerPhotoDlBack: 'Licence — Back',
  registerPhotoRcFront: 'RC Book — Front',
  registerPhotoRcBack: 'RC Book — Back',
  registerPhotoAdd: 'Add photo',
  registerPhotoUploading: 'Uploading...',
  registerPhotoRetry: 'Upload failed — tap to retry',
  registerPhotoChange: 'Change',
  registerPhotoRemove: 'Remove',
  registerPhotoSourceTitle: 'Add photo',
  registerPhotoCamera: 'Take photo',
  registerPhotoGallery: 'Choose from gallery',
  registerPhotoCancel: 'Cancel',
  registerPhotosRequired: 'Please add all 4 photos: licence front & back and RC book front & back.',
  registerPhotoPermission: 'Allow camera / photo access in Settings to add your documents.',
  registerPhotoUploadFailed: 'A photo could not be uploaded. Check your internet and try again.',
  registerOwner: 'Owner',
  registerModel: 'Model',
  registerVehicleClass: 'Class',
  registerFitnessUpto: 'Fitness upto',
  registerInsuranceUpto: 'Insurance upto',
  registerLicenceHolder: 'Holder',
  registerLicenceValidUpto: 'Valid upto',
  registerLicenceClasses: 'Vehicle classes',
  registerRto: 'RTO',
  registerCapacity: 'Tempo Capacity (KG)',
  registerMinCapacity: 'Minimum Capacity (KG)',
  registerMinCapacityHint: 'e.g. 300',
  registerMinCapacityNote: 'The lightest load you will take. Orders below this will not ring you.',
  registerMinCapacityValidation: 'Enter the minimum capacity in KG (0 to 20000)',
  registerMaxCapacity: 'Maximum Capacity (KG)',
  registerMaxCapacityHint: 'e.g. 1000',
  registerMaxCapacityNote: 'The most your tempo can carry. Orders above this will not ring you.',
  registerMaxCapacityValidation: 'Enter the maximum capacity in KG (1 to 20000)',
  registerMaxAboveMinValidation: 'Maximum capacity must be more than the minimum capacity',
  registerOptional: '(optional)',
  registerOptionalTitle: 'Other details (optional)',
  registerOptionalNote: 'You can skip these now and add them later from the app. They become compulsory after a few trips.',
  photoSourceSubtitle: 'How do you want to add this photo?',
  photoSourceCameraNote: 'Open the camera and click a photo',
  photoSourceGalleryNote: 'Pick a photo already on your phone',
  detailsTitle: 'Complete your details',
  detailsSubtitle: 'Add your name, licence details and document photos. You need these to keep getting trips.',
  detailsSave: 'SAVE DETAILS',
  detailsSaved: 'Your details have been saved.',
  detailsAllDone: 'All your details are complete. Thank you!',
  detailsMissingCount: '{count} details still missing',
  detailsLoadFailed: 'Could not load your details. Pull down to try again.',
  detailsNothingToSave: 'Fill in at least one detail or add a photo to save.',
  detailsBannerTitle: 'Complete your details',
  detailsBannerTripsLeft: 'Add your licence and document photos. {count} trips left before this is required.',
  detailsBannerNoLimit: 'Add your licence and document photos to complete your profile.',
  detailsBannerAction: 'COMPLETE NOW',
  detailsBlockedTitle: 'Details required',
  detailsBlockedBody: 'You have completed {count} trips. To keep getting new trips, please add your name, licence details and document photos.',
  detailsBlockedAction: 'FILL DETAILS NOW',
  detailsMenu: 'My Details',

  // The outcome popups.
  registerRequiredTitle: 'Registration pending',
  registerRequiredMessage: 'This number has not been registered yet. Please complete your registration first — an admin will review it and approve your account.',
  registerNow: 'REGISTER NOW',
  registerWaitingTitle: 'Waiting for approval',
  registerApprovedTitle: 'Registration approved',
  registerApprovedMessage: 'Your registration has been approved. You can now log in with your mobile number.',
  registerRejectedTitle: 'Registration rejected',
  registerRejectedMessage: 'Your registration was not approved by the admin. Please register again and correct what was wrong. Your earlier details will already be filled in.',
  registerAgain: 'REGISTER AGAIN',
  registerRejectedReasonLabel: 'Reason',
  // The form was refused because the vehicle or licence is on someone else's
  // record. Titled as an error, not as an approval — the message under it is
  // the server's, and says which of the two is already saved.
  registerErrorTitle: 'Registration error',
  registerExistsTitle: 'Already registered',
  registerExistsMessage: 'This vehicle or licence is already registered with us.',
  registerOk: 'OK',
  registerGoToLogin: 'GO TO LOGIN',
  registerBackToLoginCta: 'BACK TO LOGIN',

  // The waiting screen. Submitting used to end at a popup and a trip back to
  // login, which left the driver holding nothing — no confirmation they could
  // return to, and a LOG IN button that would not let them in. This screen is
  // where a pending driver lives instead, and the decision arrives on it.
  pendingBody:
    'We have your details. An admin will review them and approve your account — this usually takes a few hours.',
  // The big status words, in the circle the dashboard uses for "no trip".
  pendingCircleWaiting: 'Waiting for\nApproval',
  // Stands in for the name on the waiting screen's driver card until the form
  // supplies a real one. The card is the dashboard's own, and an empty line
  // above the number reads as something failing to load rather than as a
  // detail not yet given.
  pendingDriverFallback: 'Driver',
  pendingSubmittedTitle: 'What you submitted',
  pendingVehicle: 'Vehicle',
  pendingLicence: 'Licence',
  pendingSubmittedAt: 'Submitted',
  pendingNotifyNote:
    'You will get a notification as soon as a decision is made. You can close the app — we check again every time you open it.',
  pendingCheckStatus: 'CHECK STATUS',
  pendingCheckFailed: 'Could not reach the server. Check your connection and try again.',

  // Shown on the waiting screen to a driver who skipped the details step. An
  // admin cannot decide on a registration that is only a mobile number, so
  // this is the one thing on that screen worth doing — said as the next step
  // it is, and given the primary button, with waiting demoted beneath it.
  pendingIncompleteTitle: 'Your details are not filled in yet',
  pendingIncompleteBody:
    'We only have your mobile number. Add your vehicle and licence details so an admin can review and approve you.',
  pendingCompleteDetails: 'COMPLETE YOUR DETAILS',
  pendingCircleIncomplete: 'Details\nPending',
  // Replaces pendingBody for the same driver: nothing is being reviewed yet,
  // so promising a decision in a few hours would be a lie.
  pendingIncompleteWait:
    'Nothing has been sent for review yet. Once your details are in, an admin will approve your account — usually within a few hours.',
  // The waiting screen's own title, for a driver who has not sent anything to
  // wait on. "Waiting for approval" over a registration nobody has been shown
  // would be the screen telling them a lie about where they stand.
  registerIncompleteTitle: 'Finish registering',
  // Replaces the "you will be notified" note while the details are missing:
  // a decision cannot arrive, so the only thing worth promising is that what
  // they have done so far is not lost.
  pendingIncompleteNote:
    'Your mobile number is verified and saved on this phone. Add the rest whenever you have your papers with you.',

  // Broadcast dispatch (new — no Flutter counterpart)
  newOrderTitle: 'NEW ORDER',
  offerPickup: 'PICKUP',
  offerDrop: 'DROP',
  offerAway: 'away',
  offerAccept: 'ACCEPT',
  offerReject: 'REJECT',
  offerExpiresIn: 'Expires in',
  offerSeconds: 's',
  offerTaken: 'Another driver took this order',
  offerExpiredNotice: 'The order expired before you answered',
  offerCancelledNotice: 'This order was cancelled',
  offerFailedNotice: 'Could not accept the order. Please try again.',
  offerUnavailableNotice: 'This order is no longer available',
  offerWaiting: 'Confirming…',
  offerYouEarn: 'YOU EARN',
  offerFare: 'ORDER FARE',
  offerSplitCustomer: 'Customer order',
  offerSplitCommission: 'Tiles Drop commission',
  offerSplitYou: 'You get',
  // Read out over the ducked siren when an offer rings. {pickup}/{drop} are
  // the place names, {amount} the earning in plain digits.
  offerVoice: 'New order. Pickup location: {pickup}. Delivery location: {drop}.',
  offerVoiceEarning: 'Your earning: {amount} rupees.',
  tripCancelVoiceCustomer: 'Order cancelled. The customer {name} has cancelled trip number {trip}. There is no charge to you.',
  tripCancelVoiceCustomerNoName: 'Order cancelled. The customer has cancelled trip number {trip}. There is no charge to you.',
  tripCancelVoiceAdmin: 'Order cancelled. The admin has cancelled trip number {trip}.',
  offerLiveTitle: 'New order',
  offerMuteVoice: 'Mute voice',
  offerLivePickup: 'Pickup',
  offerLiveDrop: 'Delivery',
  offerLiveEarning: 'You earn',
  offerLoad: 'LOAD',
  offerMinimise: 'Dismiss for now',
  // Double-check on the offer card. The clock keeps running while it is open.
  confirmAcceptOfferLabel: 'ACCEPT ORDER',
  confirmAcceptOfferTitle: 'Are you sure?',
  confirmAcceptOfferBody:
    'You are taking this order. Head to the pickup once it is confirmed.',
  confirmAcceptOfferAction: 'YES, ACCEPT',
  confirmRejectOfferLabel: 'REJECT ORDER',
  confirmRejectOfferTitle: 'Are you sure?',
  confirmRejectOfferBody:
    'This order will go to other drivers and you will not see it again.',
  confirmRejectOfferAction: 'YES, REJECT',
  confirmGoBack: 'GO BACK',
  offerPending: 'NEW ORDERS',
  offerTapToOpen: 'Tap to view',

  // Live tracking
  liveTracking: 'Live Tracking',
  trackingOffline: 'Reconnecting…',
  trackingOn: 'Customer can see you live',
  trackingPermissionNeeded:
    'Background location is off, so the customer only sees you while this app is open. Enable "Allow all the time" in Settings for full tracking.',
  youAreHere: 'You',

  // Shared
  dialogCancel: 'Cancel',
  trip: 'Trip',
  statusCancelled: 'Cancelled',

  // Language picker (profile and dashboard)
  language: 'Language',
  languageHint: 'The app will show in the language you choose.',
  // Wallet (sidebar)
  sideBarWallet: 'Wallet',
  dutyOnTripTitle: 'You are on a trip',
  dutyOnTripMessage: 'You can go OFF DUTY after this trip is delivered.',
  dutyOnTripOk: 'OK',
  themeToDark: 'Switch to dark mode',
  themeToLight: 'Switch to light mode',
  walletBalance: 'Balance due',
  walletEarned: 'Total earned',
  walletPaid: 'Paid to you',
  walletTrips: 'Delivered trips',
  walletTabTrips: 'Trips',
  walletTabPayments: 'Payments',
  walletNoTrips: 'Your delivered tempo trips and what each one earned will show here.',
  walletNoPayments: 'No payments yet. Money the office pays you will show here.',
  walletModeCash: 'Cash',
  walletModeUpi: 'Online (UPI)',
  walletLoadFailed: 'Could not load your wallet. Check your internet and try again.',
  walletRetry: 'Try again',
  walletCharges: 'Charges',
  walletTabCharges: 'Charges',
  walletNoCharges: 'No charges. Money taken for cancelling an accepted trip will show here.',
  walletChargeTitle: 'Trip cancel charge',
  walletChargeByOffice: 'Cancelled by the office',
  walletOwe: 'You owe the office',
  walletOweHint: 'Your next delivered trips will pay this back.',
  walletTabAll: 'All',
  walletTabRefunds: 'Refunds',
  walletRefunds: 'Refunded',
  walletNoEntries: 'Nothing in your wallet yet. Trips, payments, charges and refunds will show here.',
  walletNoRefunds: 'No refunds yet. Charges the office gives back to you will show here.',
  walletRefundTitle: 'Charge refunded',
  walletRefundOf: 'Charge was ₹{amount}',

  // Duty switch label when the driver is off duty
  offDuty: 'OFF DUTY',

  // First-run language screen, shown before login
  chooseLanguageTitle: 'Choose your language',
  chooseLanguageHint: 'You can change it later from the login screen or the dashboard.',
  languageContinue: 'CONTINUE',


  // Forced update, when a newer version is on the Play Store
  updateRequiredTitle: 'Update required',
  updateRequiredMessage:
    'A new version of Tiles Drop Saathi is available. Please update to keep using the app. Your trips and data stay as they are.',
  updateNow: 'UPDATE NOW',
  // Trip earning on the dashboard card and trip details. It follows the
  // loaded/delivered weight, so it can differ from what the offer showed.
  tripEarning: 'Your earning',
  tripEarningWas: 'Was',
  tripEarningChanged: 'Changed with the loaded / delivered weight',
  // Banner on Confirm Load / Confirm Delivery. Fares follow weight only.
  loadNoticeLoadHint:
    'Enter what was actually loaded. More KG can raise your earning, less KG can lower it. Quantity alone does not change it. Use Add Item for anything extra.',
  loadNoticeDeliverHint:
    'Change the figures only if less was handed over than was loaded. Less KG can lower your earning. Quantity alone does not change it.',
  loadNoticeNoFareLoadHint:
    'Enter what was actually loaded. Use Add Item for anything extra. The office will see these figures.',
  loadNoticeChanged: 'Load changed',
  loadNoticeMoreWeight: 'More weight: your earning can go up, and the customer pays more.',
  loadNoticeLessWeight: 'Less weight: your earning can go down, and the customer pays less.',
  loadNoticeQtyOnly: 'Weight is the same, so your earning does not change.',
  loadNoticeItemsAdded: 'Extra items added',
  loadNoticeProductChanged: 'Product or size changed. The office and customer will see the new load.',
  loadNoticeAfterConfirm: 'Your exact earning updates after you confirm.',
  dutyOffLocationTitle: 'Location is off',
  dutyOffLocationBody:
    'You have gone Off Duty because location is off. Turn it on and go On Duty again to get trips.',
  dutyNeedsLocationBody: 'Turn on location and allow it for this app to go On Duty.',
  // Fireworks screen after a delivery
  deliveredCelebrateTitle: 'Well done! Delivered 🎉',
  deliveredCelebrateBody: 'The load has reached the customer. Thank you for a safe trip!',
  deliveredCelebrateDone: 'DONE',
  // After answering an offer: congratulations on an accept, encouragement on a decline
  acceptedCheerTitle: 'Congratulations! 🎉',
  acceptedCheerBody: 'This trip is yours. Drive safe and deliver on time.',
  acceptedCheerAction: "LET'S GO",
  cheerFromBrand: 'Best wishes from Tiles Drop Saathi',
  rejectedCheerTitle: 'No problem 👍',
  rejectedCheerBody: 'Please accept the next trip.',
  rejectedCheerHint: 'More trips, more earning!',
  rejectedCheerAction: 'OK',
  // Optional driver photo at registration
  registerProfilePhotoTitle: 'Your photo (optional)',
  registerProfilePhotoNote: 'A clear photo of your face. It shows on your dashboard; you can skip it.',
  registerProfilePhotoAdd: 'Add photo',
  // Profile screen
  profilePhotoTitle: 'Profile photo',
  profilePhotoAdd: 'Add photo',
  profilePhotoChange: 'Change photo',
  profilePhotoRemove: 'Remove photo',
  profilePhotoFailed: 'Could not update the photo. Please try again.',
  profileActive: 'Active',
  profileMemberSince: 'Member since',
  profileVehicleSection: 'Vehicle & Licence',
  profilePersonalSection: 'Personal Details',
  profileDrivingLicence: 'Driving Licence',
  profilePhotoSheetHint: 'Shown on your dashboard and to the office',
  profilePhotoCameraHint: 'Click a new photo with the camera',
  profilePhotoGalleryHint: 'Pick a photo from your phone',
  profilePhotoView: 'View photo',
  profilePhotoViewHint: 'See your photo full screen',
  profilePhotoRemoveHint: 'The default avatar will show instead',
  profilePhotoRemoveConfirm: 'Remove your photo?',
  profilePhotoRemoveYes: 'Yes, remove',
  profilePhotoConfirmTitle: 'Use this photo?',
  profilePhotoConfirmHint: 'This is how your photo will look. Tap Add photo to save it.',
  profilePhotoPickAnother: 'Choose another',
  today: 'Today',
  yesterday: 'Yesterday',
  historyEmpty: 'No trips yet. Trips you accept will show up here.',
  tabRejected: 'Rejected',
  rejectedSubtitle: 'Trip offers you declined',
  rejectedEmpty: 'You have not rejected any trip offers.',
  rejectedOffer: 'Offer',
  notificationsEmpty: 'No notifications yet. New trips and payments will show up here.',
  notificationNewTrip: 'New trip assigned',
  notificationNew: 'New',
  notificationDeleteAll: 'Delete all',
  notificationSelected: '{count} selected',
  notificationSelectAll: 'Select all',
  notificationDeleteOneTitle: 'Delete this notification?',
  notificationDeleteSomeTitle: 'Delete {count} notifications?',
  notificationDeleteAllTitle: 'Delete all notifications?',
  notificationDeleteMessage: 'They will be removed from this list. This cannot be undone.',
  notificationDeleteConfirm: 'DELETE',
  notificationDeleteFailed: 'Could not delete. Check your internet and try again.',
  notificationSelectHint: 'Long-press a notification to select several.',
  // Earnings strip on the dashboard (period picked from a sheet)
  earningsToday: "Today's Earnings",
  earnings7Days: 'Last 7 Days Earnings',
  earningsMonth: "This Month's Earnings",
  earnings3Months: 'Last 3 Months Earnings',
  earningsOptToday: 'Today',
  earningsOpt7Days: 'Last 7 days',
  earningsOptMonth: 'This month',
  earningsOpt3Months: 'Last 3 months',
  earningsSheetTitle: 'See earnings for',
  earningsTripCount: '{count} trips',

  // Payment at the door (single-pickup tempo orders): the trip's QR card.
  collectPayTitle: 'Collect payment',
  collectPaySubtitle: 'Full order amount, by UPI',
  collectPayScan: 'Ask the customer to scan this QR with any UPI app: GPay, PhonePe, Paytm.',
  collectPayNotYours: 'This money goes to Tiles Drop, not to you. Your earning is paid to you separately.',
  collectPayWaiting: 'Waiting for the customer to pay…',
  collectPayRefresh: 'Refresh QR',
  collectPayTest: 'Make a test payment',
  collectPayPreparing: 'Preparing the invoice…',
  collectPayPreparingBody: 'The payment QR will show here in a few seconds.',
  collectPayPaidTitle: 'Payment received',
  collectPayPaidBody: 'The customer has paid the full order. Thank you!',
  collectPayError: 'Could not load the payment QR.',
  collectPayRetry: 'Try again',
  collectPayOrder: 'Order {order}',
  collectPayShare: 'Send QR on WhatsApp',
  collectPaySharing: 'Sending…',
  collectPaySentTitle: 'Sent on WhatsApp',
  collectPaySentBody: 'The QR and a payment link were sent to the customer’s WhatsApp ({to}).',
  collectPayShareFailed: 'Could not send on WhatsApp',
  collectPayShareAgain: 'Send again on WhatsApp',
  collectPaySentShort: 'Sent on WhatsApp',
  collectPayResendIn: 'Again in {time}',
  collectPayLinkLabel: 'Payment link',
  collectPayThisOrder: 'Delivered order',
  collectPayCancelCharge: 'Cancel charge',
  collectPayCancelledOrder: 'Cancelled order {order}',
  collectPayTotal: 'Total to collect',
  collectPayChargesNote: "Includes the customer's unpaid cancel charge for an order they cancelled after a driver accepted. All of it goes to Tiles Drop.",
  collectPayChargesPaid: 'Incl. cancel charges {amount}',
};

export type StringKey = keyof typeof en;
export type Translations = Record<StringKey, string>;
