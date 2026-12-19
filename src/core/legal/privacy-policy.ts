/**
 * The Tiles Drop Saathi privacy policy, in each app language.
 *
 * The website copy (tilesdrop.com/saathi-privacy.php, the URL Play links to)
 * is English only, so the app carries its own: a driver reading Gujarati gets
 * the policy in Gujarati, and it opens without a network. The English text is
 * the website's word for word. When the policy changes, change the website
 * file (~/Desktop/TilesDropSaathi-Website/saathi-privacy.php) and all three
 * languages here together, and move LAST_UPDATED.
 */
import type { Language } from '@/core/i18n/language';

interface PolicyCopy {
  title: string;
  updated: string;
  body: string;
}

const MAIL = 'info@tilesdrop.in';
const DELETE_MAIL = `mailto:${MAIL}?subject=Delete%20my%20Tiles%20Drop%20Saathi%20account`;

const COPY: Record<Language, PolicyCopy> = {
  en: {
    title: 'Tiles Drop Saathi – Privacy Policy',
    updated: 'Last updated: 19 December 2026',
    body: `
  <p>This Privacy Policy explains how Tiles Drop (Morbi, Gujarat, India) collects, uses and protects information when drivers and vehicle owners use the <strong>Tiles Drop Saathi</strong> mobile app (package <code>com.tilesdrop.partner</code>). The app lets registered drivers receive transport orders, navigate to pickup and delivery points, and complete trips for Tiles Drop.</p>
  <p>For customers of Tiles Drop, our general policy is at <a href="https://www.tilesdrop.com/privacy.php">tilesdrop.com/privacy.php</a>.</p>

  <h2>1. Information we collect</h2>
  <ul>
    <li><strong>Registration details:</strong> name, mobile number, date of birth, driving licence number and vehicle number.</li>
    <li><strong>Location:</strong> precise location of your device. See section 2.</li>
    <li><strong>Photos:</strong> photos you take or choose in the app, such as your driving licence and vehicle RC, and the weight slip and invoice for a trip.</li>
    <li><strong>Bank details for withdrawals:</strong> account holder name, account number, IFSC code and bank name, only if you add them to withdraw your earnings. See section 3.</li>
    <li><strong>Payment records:</strong> subscription payments, UPI AutoPay status and withdrawals: amount, date, status, payment method and reference number.</li>
    <li><strong>Trip and earnings records:</strong> orders offered to you, trips you accept and complete, and your wallet balance and earnings.</li>
    <li><strong>Device information:</strong> a notification token and a device identifier, used to send you new orders and keep you signed in.</li>
  </ul>

  <h2>2. Location, including background location</h2>
  <div class="box">
    <p><strong>Tiles Drop Saathi collects location data to send you nearby orders and to let the office and the customer follow the vehicle along its route. It does this while you are On Duty or carrying an order, including when the app is closed or not in use.</strong></p>
    <p>Location is not collected when you are Off Duty and have no active trip. While location is being collected, Android shows a notification. You can stop it at any time by going Off Duty, or by changing the location permission in your phone settings. Without location the app cannot offer you orders or complete trips.</p>
  </div>

  <h2 id="payments">3. Payments, bank details and subscription</h2>
  <p>Online payments in the app are processed by <strong>Cashfree Payments</strong>, a payment company in India. Cashfree handles your payment data under its own <a href="https://www.cashfree.com/privacypolicy/">privacy policy</a>.</p>
  <ul>
    <li><strong>Subscription payments:</strong> when you pay, we send Cashfree your name, mobile number, email address (if we have it) and the amount. If you type a UPI ID, we pass it to Cashfree only to send you the payment request.</li>
    <li><strong>UPI AutoPay:</strong> if you approve AutoPay, the subscription price is taken from your bank account every period until you cancel. You can cancel at any time in the app (menu → Subscription) or in your UPI app.</li>
    <li><strong>UPI apps on your phone:</strong> the app checks which UPI apps are installed, only to show them as payment choices.</li>
    <li><strong>Withdrawals:</strong> we use your bank details only to pay your earnings to you. To make sure the money goes to the right person, we send the account number, IFSC code and account holder name to Cashfree, which checks them with the bank and tells us whether the account is valid and the name on it.</li>
    <li><strong>Customer payments at delivery:</strong> the app can show a Cashfree UPI QR code for the customer to pay Tiles Drop. The app shows you the order amount and whether it is paid.</li>
  </ul>
  <p><strong>We never ask for or store your UPI PIN, card number, CVV, net banking password or bank OTP.</strong> You enter these only in your UPI app or on the secure payment page of Cashfree or your bank.</p>

  <h2>4. How we use your information</h2>
  <ul>
    <li>To verify and approve your driver account.</li>
    <li>To offer you orders near you and ring your phone when a new order arrives.</li>
    <li>To show directions to pickup and delivery addresses.</li>
    <li>To show live trip progress to the Tiles Drop office and to the customer of that order.</li>
    <li>To record trip proof (weight slip, invoice) and calculate your earnings.</li>
    <li>To take subscription payments, and to verify your bank account and pay your withdrawals.</li>
    <li>To provide support, prevent fraud and meet legal requirements.</li>
  </ul>
  <p>We do not sell your personal information and we do not use it for advertising.</p>

  <h2>5. Who we share it with</h2>
  <ul>
    <li><strong>Tiles Drop staff</strong> who manage dispatch, support and payments.</li>
    <li><strong>The customer of an order</strong>: your name, vehicle number and live location during that trip only.</li>
    <li><strong>Service providers</strong> who run parts of the service for us: Google Firebase (notifications), Google Maps (maps and directions) and our cloud hosting providers. They process data only on our behalf.</li>
    <li><strong>Cashfree Payments</strong>: the payment and bank details listed in section 3, to process payments and verify bank accounts.</li>
    <li><strong>Authorities</strong>, when required by law.</li>
  </ul>

  <h2>6. Security and retention</h2>
  <p>All data travels between the app and our servers over encrypted (HTTPS) connections. Your full bank account number is seen only by you and by the Tiles Drop staff who pay withdrawals. We keep your account data while your account is active. Trip and payment records may be kept for as long as required for accounting, tax and legal purposes, even after the account is deleted.</p>

  <h2 id="delete-account">7. Deleting your account and data</h2>
  <p>You can delete your account in either of these ways:</p>
  <ul>
    <li><strong>In the app:</strong> open the menu → <strong>Delete Account</strong> → confirm.</li>
    <li><strong>By email:</strong> write to <a href="${DELETE_MAIL}">${MAIL}</a> from any address, with the subject "Delete my Tiles Drop Saathi account" and your registered mobile number. We will confirm and complete the request within 30 days.</li>
  </ul>
  <p>If you have an active subscription with UPI AutoPay, please cancel it before you delete your account, so that no more payments are taken from your bank.</p>
  <p>When your account is deleted, we delete or anonymise your profile, registration details, saved bank details, location history and photos. We may keep completed trip and payment records that we must retain by law, and delete them when that period ends.</p>

  <h2>8. Children</h2>
  <p>The app is only for adult drivers (18 years and above) with a valid driving licence. We do not knowingly collect data from children.</p>

  <h2>9. Changes to this policy</h2>
  <p>We may update this policy. The latest version will always be available on this page, with the date it was last updated.</p>

  <h2>10. Contact us</h2>
  <p>ALWAYS ROADWAYS PRIVATE LIMITED (Brand: Tiles Drop), Morbi, Gujarat, India<br>
  Email: <a href="mailto:${MAIL}">${MAIL}</a><br>
  Phone: <a href="tel:+919737201001">+91 9737201001</a></p>`,
  },

  hi: {
    title: 'Tiles Drop Saathi – प्राइवेसी पॉलिसी',
    updated: 'आख़िरी बदलाव: 19 दिसंबर 2026',
    body: `
  <p>यह प्राइवेसी पॉलिसी बताती है कि जब ड्राइवर और गाड़ी मालिक <strong>Tiles Drop Saathi</strong> मोबाइल ऐप (पैकेज <code>com.tilesdrop.partner</code>) इस्तेमाल करते हैं, तब Tiles Drop (मोरबी, गुजरात, भारत) उनकी जानकारी कैसे इकट्ठा करता है, इस्तेमाल करता है और सुरक्षित रखता है। इस ऐप से रजिस्टर्ड ड्राइवर ट्रांसपोर्ट ऑर्डर पाते हैं, पिकअप और डिलीवरी की जगह तक रास्ता देखते हैं, और Tiles Drop के लिए ट्रिप पूरी करते हैं।</p>
  <p>Tiles Drop के ग्राहकों के लिए हमारी आम पॉलिसी <a href="https://www.tilesdrop.com/privacy.php">tilesdrop.com/privacy.php</a> पर है।</p>

  <h2>1. हम कौन-सी जानकारी लेते हैं</h2>
  <ul>
    <li><strong>रजिस्ट्रेशन की जानकारी:</strong> नाम, मोबाइल नंबर, जन्म तारीख, ड्राइविंग लाइसेंस नंबर और गाड़ी नंबर।</li>
    <li><strong>लोकेशन:</strong> आपके फ़ोन की सटीक लोकेशन। भाग 2 देखें।</li>
    <li><strong>फ़ोटो:</strong> ऐप में आप जो फ़ोटो खींचते या चुनते हैं, जैसे आपका ड्राइविंग लाइसेंस और गाड़ी की RC, और ट्रिप की वज़न पर्ची और बिल।</li>
    <li><strong>पैसे निकालने के लिए बैंक की जानकारी:</strong> खाताधारक का नाम, खाता नंबर, IFSC कोड और बैंक का नाम, सिर्फ़ तब जब आप अपनी कमाई निकालने के लिए इन्हें जोड़ते हैं। भाग 3 देखें।</li>
    <li><strong>पेमेंट का रिकॉर्ड:</strong> सब्सक्रिप्शन के पेमेंट, UPI AutoPay की स्थिति और निकाले गए पैसे: रकम, तारीख, स्थिति, पेमेंट का तरीक़ा और रेफ़रेंस नंबर।</li>
    <li><strong>ट्रिप और कमाई का रिकॉर्ड:</strong> आपको भेजे गए ऑर्डर, आपकी ली और पूरी की गई ट्रिप, और आपका वॉलेट बैलेंस और कमाई।</li>
    <li><strong>फ़ोन की जानकारी:</strong> एक नोटिफ़िकेशन टोकन और एक डिवाइस पहचान, ताकि आपको नए ऑर्डर भेजे जा सकें और आप लॉगिन रहें।</li>
  </ul>

  <h2>2. लोकेशन, बैकग्राउंड लोकेशन समेत</h2>
  <div class="box">
    <p><strong>Tiles Drop Saathi आपकी लोकेशन लेता है ताकि आपको पास के ऑर्डर भेजे जा सकें और ऑफ़िस व ग्राहक रास्ते में गाड़ी को देख सकें। यह तब होता है जब आप ड्यूटी पर हों या कोई ऑर्डर ले जा रहे हों — तब भी जब ऐप बंद हो या इस्तेमाल में न हो।</strong></p>
    <p>जब आप ड्यूटी से बाहर हों और कोई चालू ट्रिप न हो, तब लोकेशन नहीं ली जाती। लोकेशन लेते समय Android एक नोटिफ़िकेशन दिखाता है। आप कभी भी ड्यूटी बंद करके, या फ़ोन की सेटिंग में लोकेशन की अनुमति बदलकर इसे रोक सकते हैं। लोकेशन के बिना ऐप आपको ऑर्डर नहीं दे सकता और ट्रिप पूरी नहीं हो सकती।</p>
  </div>

  <h2 id="payments">3. पेमेंट, बैंक की जानकारी और सब्सक्रिप्शन</h2>
  <p>ऐप में ऑनलाइन पेमेंट <strong>Cashfree Payments</strong> के ज़रिए होते हैं, जो भारत की एक पेमेंट कंपनी है। Cashfree आपका पेमेंट डेटा अपनी <a href="https://www.cashfree.com/privacypolicy/">प्राइवेसी पॉलिसी</a> के अनुसार संभालती है।</p>
  <ul>
    <li><strong>सब्सक्रिप्शन का पेमेंट:</strong> जब आप पेमेंट करते हैं, हम Cashfree को आपका नाम, मोबाइल नंबर, ईमेल (अगर हमारे पास हो) और रकम भेजते हैं। अगर आप UPI ID लिखते हैं, तो वह Cashfree को सिर्फ़ आपको पेमेंट रिक्वेस्ट भेजने के लिए दी जाती है।</li>
    <li><strong>UPI AutoPay:</strong> अगर आप AutoPay मंज़ूर करते हैं, तो जब तक आप कैंसल नहीं करते, हर अवधि में सब्सक्रिप्शन की रकम आपके बैंक खाते से कटती है। आप इसे कभी भी ऐप में (मेन्यू → सब्सक्रिप्शन) या अपने UPI ऐप में कैंसल कर सकते हैं।</li>
    <li><strong>आपके फ़ोन के UPI ऐप:</strong> ऐप देखता है कि कौन-से UPI ऐप इंस्टॉल हैं, सिर्फ़ उन्हें पेमेंट के विकल्प के तौर पर दिखाने के लिए।</li>
    <li><strong>पैसे निकालना:</strong> आपकी बैंक जानकारी का इस्तेमाल हम सिर्फ़ आपकी कमाई आपको देने के लिए करते हैं। पैसा सही व्यक्ति को जाए, इसके लिए हम खाता नंबर, IFSC कोड और खाताधारक का नाम Cashfree को भेजते हैं। Cashfree बैंक से जाँच करके बताती है कि खाता सही है या नहीं और वह किसके नाम पर है।</li>
    <li><strong>डिलीवरी पर ग्राहक का पेमेंट:</strong> ऐप Cashfree का UPI QR कोड दिखा सकता है, जिससे ग्राहक Tiles Drop को पेमेंट करता है। ऐप आपको ऑर्डर की रकम और पेमेंट हुआ या नहीं, यह दिखाता है।</li>
  </ul>
  <p><strong>हम आपका UPI PIN, कार्ड नंबर, CVV, नेट बैंकिंग पासवर्ड या बैंक OTP कभी नहीं माँगते और न ही रखते हैं।</strong> ये आप सिर्फ़ अपने UPI ऐप में, या Cashfree या अपने बैंक के सुरक्षित पेमेंट पेज पर डालते हैं।</p>

  <h2>4. हम आपकी जानकारी का इस्तेमाल कैसे करते हैं</h2>
  <ul>
    <li>आपका ड्राइवर अकाउंट जाँचने और मंज़ूर करने के लिए।</li>
    <li>आपके पास के ऑर्डर देने के लिए, और नया ऑर्डर आने पर आपका फ़ोन बजाने के लिए।</li>
    <li>पिकअप और डिलीवरी के पते तक रास्ता दिखाने के लिए।</li>
    <li>Tiles Drop ऑफ़िस और उस ऑर्डर के ग्राहक को ट्रिप की लाइव स्थिति दिखाने के लिए।</li>
    <li>ट्रिप का सबूत (वज़न पर्ची, बिल) रखने और आपकी कमाई का हिसाब करने के लिए।</li>
    <li>सब्सक्रिप्शन का पेमेंट लेने, आपका बैंक खाता जाँचने और आपके निकाले गए पैसे भेजने के लिए।</li>
    <li>मदद देने, धोखाधड़ी रोकने और क़ानूनी ज़रूरतें पूरी करने के लिए।</li>
  </ul>
  <p>हम आपकी निजी जानकारी बेचते नहीं हैं और विज्ञापन के लिए इस्तेमाल नहीं करते।</p>

  <h2>5. हम जानकारी किसके साथ साझा करते हैं</h2>
  <ul>
    <li><strong>Tiles Drop का स्टाफ़</strong>, जो डिस्पैच, मदद और भुगतान संभालता है।</li>
    <li><strong>ऑर्डर का ग्राहक</strong>: सिर्फ़ उसी ट्रिप के दौरान आपका नाम, गाड़ी नंबर और लाइव लोकेशन।</li>
    <li><strong>सेवा देने वाली कंपनियाँ</strong>, जो हमारे लिए सेवा के कुछ हिस्से चलाती हैं: Google Firebase (नोटिफ़िकेशन), Google Maps (नक़्शा और रास्ता) और हमारी क्लाउड होस्टिंग कंपनियाँ। ये सिर्फ़ हमारी ओर से डेटा पर काम करती हैं।</li>
    <li><strong>Cashfree Payments</strong>: भाग 3 में बताई गई पेमेंट और बैंक की जानकारी, पेमेंट करने और बैंक खाता जाँचने के लिए।</li>
    <li><strong>सरकारी विभाग</strong>, जब क़ानून के तहत ज़रूरी हो।</li>
  </ul>

  <h2>6. सुरक्षा और डेटा कितने समय रखा जाता है</h2>
  <p>ऐप और हमारे सर्वर के बीच सारा डेटा एन्क्रिप्टेड (HTTPS) कनेक्शन से जाता है। आपका पूरा बैंक खाता नंबर सिर्फ़ आपको और पैसे भेजने वाले Tiles Drop के स्टाफ़ को दिखता है। जब तक आपका अकाउंट चालू है, हम आपका अकाउंट डेटा रखते हैं। ट्रिप और भुगतान के रिकॉर्ड हिसाब-किताब, टैक्स और क़ानूनी कारणों से जितने समय ज़रूरी हो उतने समय रखे जा सकते हैं, अकाउंट डिलीट होने के बाद भी।</p>

  <h2 id="delete-account">7. अपना अकाउंट और डेटा डिलीट करना</h2>
  <p>आप इनमें से किसी भी तरीक़े से अपना अकाउंट डिलीट कर सकते हैं:</p>
  <ul>
    <li><strong>ऐप में:</strong> मेन्यू खोलें → <strong>अकाउंट डिलीट करें</strong> → पक्का करें।</li>
    <li><strong>ईमेल से:</strong> किसी भी पते से <a href="${DELETE_MAIL}">${MAIL}</a> पर लिखें, विषय "Delete my Tiles Drop Saathi account" और अपना रजिस्टर्ड मोबाइल नंबर दें। हम 30 दिन के अंदर पुष्टि करके अनुरोध पूरा करेंगे।</li>
  </ul>
  <p>अगर आपका UPI AutoPay वाला सब्सक्रिप्शन चालू है, तो अकाउंट डिलीट करने से पहले उसे कैंसल कर दें, ताकि आपके बैंक से आगे कोई पेमेंट न कटे।</p>
  <p>अकाउंट डिलीट होने पर हम आपकी प्रोफ़ाइल, रजिस्ट्रेशन की जानकारी, सेव की हुई बैंक जानकारी, लोकेशन हिस्ट्री और फ़ोटो डिलीट कर देते हैं या उनसे आपकी पहचान हटा देते हैं। जो पूरी हुई ट्रिप और भुगतान के रिकॉर्ड क़ानून के तहत रखने ज़रूरी हैं, उन्हें हम रख सकते हैं और वह समय पूरा होने पर डिलीट कर देते हैं।</p>

  <h2>8. बच्चे</h2>
  <p>यह ऐप सिर्फ़ बालिग़ ड्राइवरों (18 साल और उससे ज़्यादा) के लिए है जिनके पास सही ड्राइविंग लाइसेंस हो। हम जानबूझकर बच्चों की जानकारी नहीं लेते।</p>

  <h2>9. इस पॉलिसी में बदलाव</h2>
  <p>हम यह पॉलिसी बदल सकते हैं। नया वर्ज़न हमेशा यहीं मिलेगा, आख़िरी बदलाव की तारीख़ के साथ।</p>

  <h2>10. हमसे संपर्क करें</h2>
  <p>ALWAYS ROADWAYS PRIVATE LIMITED (ब्रांड: Tiles Drop), मोरबी, गुजरात, भारत<br>
  ईमेल: <a href="mailto:${MAIL}">${MAIL}</a><br>
  फ़ोन: <a href="tel:+919737201001">+91 9737201001</a></p>`,
  },

  gu: {
    title: 'Tiles Drop Saathi – પ્રાઇવસી પોલિસી',
    updated: 'છેલ્લો ફેરફાર: 19 ડિસેમ્બર 2026',
    body: `
  <p>આ પ્રાઇવસી પોલિસી સમજાવે છે કે જ્યારે ડ્રાઇવરો અને વાહન માલિકો <strong>Tiles Drop Saathi</strong> મોબાઇલ એપ (પેકેજ <code>com.tilesdrop.partner</code>) વાપરે છે, ત્યારે Tiles Drop (મોરબી, ગુજરાત, ભારત) તેમની માહિતી કેવી રીતે ભેગી કરે છે, વાપરે છે અને સુરક્ષિત રાખે છે. આ એપથી રજિસ્ટર્ડ ડ્રાઇવરો ટ્રાન્સપોર્ટ ઓર્ડર મેળવે છે, પિકઅપ અને ડિલિવરીની જગ્યા સુધીનો રસ્તો જુએ છે, અને Tiles Drop માટે ટ્રિપ પૂરી કરે છે.</p>
  <p>Tiles Drop ના ગ્રાહકો માટે અમારી સામાન્ય પોલિસી <a href="https://www.tilesdrop.com/privacy.php">tilesdrop.com/privacy.php</a> પર છે.</p>

  <h2>1. અમે કઈ માહિતી લઈએ છીએ</h2>
  <ul>
    <li><strong>રજિસ્ટ્રેશનની માહિતી:</strong> નામ, મોબાઇલ નંબર, જન્મ તારીખ, ડ્રાઇવિંગ લાઇસન્સ નંબર અને વાહન નંબર.</li>
    <li><strong>લોકેશન:</strong> તમારા ફોનનું ચોક્કસ લોકેશન. ભાગ 2 જુઓ.</li>
    <li><strong>ફોટા:</strong> એપમાં તમે જે ફોટા પાડો કે પસંદ કરો, જેમ કે તમારું ડ્રાઇવિંગ લાઇસન્સ અને વાહનની RC, અને ટ્રિપની વજન પાવતી અને બિલ.</li>
    <li><strong>પૈસા ઉપાડવા માટે બેંકની માહિતી:</strong> ખાતાધારકનું નામ, ખાતા નંબર, IFSC કોડ અને બેંકનું નામ, ફક્ત ત્યારે જ્યારે તમે કમાણી ઉપાડવા માટે તે ઉમેરો. ભાગ 3 જુઓ.</li>
    <li><strong>પેમેન્ટનો રેકોર્ડ:</strong> સબ્સ્ક્રિપ્શનના પેમેન્ટ, UPI AutoPay ની સ્થિતિ અને ઉપાડેલા પૈસા: રકમ, તારીખ, સ્થિતિ, પેમેન્ટની રીત અને રેફરન્સ નંબર.</li>
    <li><strong>ટ્રિપ અને કમાણીનો રેકોર્ડ:</strong> તમને મોકલેલા ઓર્ડર, તમે સ્વીકારેલી અને પૂરી કરેલી ટ્રિપ, અને તમારું વૉલેટ બેલેન્સ અને કમાણી.</li>
    <li><strong>ફોનની માહિતી:</strong> એક નોટિફિકેશન ટોકન અને એક ડિવાઇસ ઓળખ, જેથી તમને નવા ઓર્ડર મોકલી શકાય અને તમે લૉગિન રહો.</li>
  </ul>

  <h2>2. લોકેશન, બેકગ્રાઉન્ડ લોકેશન સહિત</h2>
  <div class="box">
    <p><strong>Tiles Drop Saathi તમારું લોકેશન લે છે જેથી તમને નજીકના ઓર્ડર મોકલી શકાય અને ઑફિસ તથા ગ્રાહક રસ્તામાં વાહનને જોઈ શકે. આ ત્યારે થાય છે જ્યારે તમે ડ્યુટી પર હો અથવા કોઈ ઓર્ડર લઈ જતા હો — એપ બંધ હોય કે વપરાશમાં ન હોય ત્યારે પણ.</strong></p>
    <p>જ્યારે તમે ડ્યુટી બંધ પર હો અને કોઈ ચાલુ ટ્રિપ ન હોય, ત્યારે લોકેશન લેવાતું નથી. લોકેશન લેવાતું હોય ત્યારે Android એક નોટિફિકેશન બતાવે છે. તમે ગમે ત્યારે ડ્યુટી બંધ કરીને, અથવા ફોનના સેટિંગમાં લોકેશનની પરવાનગી બદલીને તેને રોકી શકો છો. લોકેશન વગર એપ તમને ઓર્ડર આપી શકતી નથી અને ટ્રિપ પૂરી થઈ શકતી નથી.</p>
  </div>

  <h2 id="payments">3. પેમેન્ટ, બેંકની માહિતી અને સબ્સ્ક્રિપ્શન</h2>
  <p>એપમાં ઑનલાઇન પેમેન્ટ <strong>Cashfree Payments</strong> દ્વારા થાય છે, જે ભારતની એક પેમેન્ટ કંપની છે. Cashfree તમારો પેમેન્ટ ડેટા તેની પોતાની <a href="https://www.cashfree.com/privacypolicy/">પ્રાઇવસી પોલિસી</a> મુજબ સંભાળે છે.</p>
  <ul>
    <li><strong>સબ્સ્ક્રિપ્શનનું પેમેન્ટ:</strong> તમે પેમેન્ટ કરો ત્યારે અમે Cashfree ને તમારું નામ, મોબાઇલ નંબર, ઈમેલ (જો અમારી પાસે હોય) અને રકમ મોકલીએ છીએ. જો તમે UPI ID લખો, તો તે Cashfree ને ફક્ત તમને પેમેન્ટ રિક્વેસ્ટ મોકલવા માટે અપાય છે.</li>
    <li><strong>UPI AutoPay:</strong> જો તમે AutoPay મંજૂર કરો, તો તમે કેન્સલ ન કરો ત્યાં સુધી દરેક સમયગાળે સબ્સ્ક્રિપ્શનની રકમ તમારા બેંક ખાતામાંથી કપાય છે. તમે તેને ગમે ત્યારે એપમાં (મેનુ → સબ્સ્ક્રિપ્શન) અથવા તમારી UPI એપમાં કેન્સલ કરી શકો છો.</li>
    <li><strong>તમારા ફોનની UPI એપ:</strong> એપ જુએ છે કે કઈ UPI એપ ઇન્સ્ટોલ છે, ફક્ત તેમને પેમેન્ટના વિકલ્પ તરીકે બતાવવા માટે.</li>
    <li><strong>પૈસા ઉપાડવા:</strong> તમારી બેંકની માહિતી અમે ફક્ત તમારી કમાણી તમને ચૂકવવા માટે વાપરીએ છીએ. પૈસા સાચી વ્યક્તિને જાય તે માટે અમે ખાતા નંબર, IFSC કોડ અને ખાતાધારકનું નામ Cashfree ને મોકલીએ છીએ. Cashfree બેંક સાથે ચકાસીને જણાવે છે કે ખાતું સાચું છે કે નહીં અને તે કોના નામે છે.</li>
    <li><strong>ડિલિવરી વખતે ગ્રાહકનું પેમેન્ટ:</strong> એપ Cashfree નો UPI QR કોડ બતાવી શકે છે, જેનાથી ગ્રાહક Tiles Drop ને પેમેન્ટ કરે છે. એપ તમને ઓર્ડરની રકમ અને પેમેન્ટ થયું કે નહીં તે બતાવે છે.</li>
  </ul>
  <p><strong>અમે તમારો UPI PIN, કાર્ડ નંબર, CVV, નેટ બેંકિંગ પાસવર્ડ કે બેંક OTP ક્યારેય માંગતા નથી અને રાખતા નથી.</strong> તે તમે ફક્ત તમારી UPI એપમાં, અથવા Cashfree કે તમારી બેંકના સુરક્ષિત પેમેન્ટ પેજ પર નાખો છો.</p>

  <h2>4. અમે તમારી માહિતીનો ઉપયોગ કેવી રીતે કરીએ છીએ</h2>
  <ul>
    <li>તમારું ડ્રાઇવર એકાઉન્ટ ચકાસવા અને મંજૂર કરવા માટે.</li>
    <li>તમારી નજીકના ઓર્ડર આપવા માટે, અને નવો ઓર્ડર આવે ત્યારે તમારો ફોન વગાડવા માટે.</li>
    <li>પિકઅપ અને ડિલિવરીના સરનામા સુધીનો રસ્તો બતાવવા માટે.</li>
    <li>Tiles Drop ઑફિસ અને તે ઓર્ડરના ગ્રાહકને ટ્રિપની લાઇવ સ્થિતિ બતાવવા માટે.</li>
    <li>ટ્રિપનો પુરાવો (વજન પાવતી, બિલ) રાખવા અને તમારી કમાણીનો હિસાબ કરવા માટે.</li>
    <li>સબ્સ્ક્રિપ્શનનું પેમેન્ટ લેવા, તમારું બેંક ખાતું ચકાસવા અને તમે ઉપાડેલા પૈસા મોકલવા માટે.</li>
    <li>મદદ આપવા, છેતરપિંડી રોકવા અને કાયદાકીય જરૂરિયાતો પૂરી કરવા માટે.</li>
  </ul>
  <p>અમે તમારી અંગત માહિતી વેચતા નથી અને જાહેરાત માટે વાપરતા નથી.</p>

  <h2>5. અમે માહિતી કોની સાથે શેર કરીએ છીએ</h2>
  <ul>
    <li><strong>Tiles Drop નો સ્ટાફ</strong>, જે ડિસ્પેચ, મદદ અને ચુકવણી સંભાળે છે.</li>
    <li><strong>ઓર્ડરનો ગ્રાહક</strong>: ફક્ત તે ટ્રિપ દરમિયાન તમારું નામ, વાહન નંબર અને લાઇવ લોકેશન.</li>
    <li><strong>સેવા આપતી કંપનીઓ</strong>, જે અમારા માટે સેવાના અમુક ભાગ ચલાવે છે: Google Firebase (નોટિફિકેશન), Google Maps (નકશો અને રસ્તો) અને અમારી ક્લાઉડ હોસ્ટિંગ કંપનીઓ. તેઓ ફક્ત અમારા વતી ડેટા પર કામ કરે છે.</li>
    <li><strong>Cashfree Payments</strong>: ભાગ 3 માં જણાવેલી પેમેન્ટ અને બેંકની માહિતી, પેમેન્ટ કરવા અને બેંક ખાતું ચકાસવા માટે.</li>
    <li><strong>સરકારી વિભાગો</strong>, જ્યારે કાયદા હેઠળ જરૂરી હોય.</li>
  </ul>

  <h2>6. સુરક્ષા અને ડેટા કેટલો સમય રાખીએ છીએ</h2>
  <p>એપ અને અમારા સર્વર વચ્ચે બધો ડેટા એન્ક્રિપ્ટેડ (HTTPS) કનેક્શનથી જાય છે. તમારો પૂરો બેંક ખાતા નંબર ફક્ત તમને અને પૈસા મોકલનાર Tiles Drop ના સ્ટાફને દેખાય છે. તમારું એકાઉન્ટ ચાલુ હોય ત્યાં સુધી અમે તમારો એકાઉન્ટ ડેટા રાખીએ છીએ. ટ્રિપ અને ચુકવણીના રેકોર્ડ હિસાબ, ટેક્સ અને કાયદાકીય કારણોસર જેટલો સમય જરૂરી હોય તેટલો સમય રાખી શકાય છે, એકાઉન્ટ ડિલીટ થયા પછી પણ.</p>

  <h2 id="delete-account">7. તમારું એકાઉન્ટ અને ડેટા ડિલીટ કરવું</h2>
  <p>તમે આમાંથી કોઈ પણ રીતે તમારું એકાઉન્ટ ડિલીટ કરી શકો છો:</p>
  <ul>
    <li><strong>એપમાં:</strong> મેનુ ખોલો → <strong>એકાઉન્ટ ડિલીટ કરો</strong> → પુષ્ટિ કરો.</li>
    <li><strong>ઈમેલથી:</strong> કોઈ પણ સરનામેથી <a href="${DELETE_MAIL}">${MAIL}</a> પર લખો, વિષય "Delete my Tiles Drop Saathi account" અને તમારો રજિસ્ટર્ડ મોબાઇલ નંબર આપો. અમે 30 દિવસમાં પુષ્ટિ કરીને વિનંતી પૂરી કરીશું.</li>
  </ul>
  <p>જો તમારું UPI AutoPay વાળું સબ્સ્ક્રિપ્શન ચાલુ હોય, તો એકાઉન્ટ ડિલીટ કરતા પહેલા તેને કેન્સલ કરો, જેથી તમારી બેંકમાંથી આગળ કોઈ પેમેન્ટ ન કપાય.</p>
  <p>એકાઉન્ટ ડિલીટ થાય ત્યારે અમે તમારી પ્રોફાઇલ, રજિસ્ટ્રેશનની માહિતી, સેવ કરેલી બેંકની માહિતી, લોકેશન હિસ્ટ્રી અને ફોટા ડિલીટ કરીએ છીએ અથવા તેમાંથી તમારી ઓળખ દૂર કરીએ છીએ. જે પૂરી થયેલી ટ્રિપ અને ચુકવણીના રેકોર્ડ કાયદા હેઠળ રાખવા જરૂરી હોય, તે અમે રાખી શકીએ છીએ અને તે સમય પૂરો થાય ત્યારે ડિલીટ કરીએ છીએ.</p>

  <h2>8. બાળકો</h2>
  <p>આ એપ ફક્ત પુખ્ત ડ્રાઇવરો (18 વર્ષ અને તેથી વધુ) માટે છે જેમની પાસે માન્ય ડ્રાઇવિંગ લાઇસન્સ હોય. અમે જાણીજોઈને બાળકોની માહિતી લેતા નથી.</p>

  <h2>9. આ પોલિસીમાં ફેરફાર</h2>
  <p>અમે આ પોલિસી બદલી શકીએ છીએ. નવું વર્ઝન હંમેશા અહીં જ મળશે, છેલ્લા ફેરફારની તારીખ સાથે.</p>

  <h2>10. અમારો સંપર્ક કરો</h2>
  <p>ALWAYS ROADWAYS PRIVATE LIMITED (બ્રાન્ડ: Tiles Drop), મોરબી, ગુજરાત, ભારત<br>
  ઈમેલ: <a href="mailto:${MAIL}">${MAIL}</a><br>
  ફોન: <a href="tel:+919737201001">+91 9737201001</a></p>`,
  },
};

/** The full page, styled like the website's, ready for a WebView. */
export function privacyPolicyHtml(language: Language): string {
  const { title, updated, body } = COPY[language];
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root { --text: #3f5f6b; --heading: #003547; --header: #0a3f52; --footer: #001f2a; --bg: #f7fafb; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--text); background: var(--bg); line-height: 1.65; }
  header { background: var(--header); color: #fff; padding: 28px 16px; text-align: center; }
  header h1 { margin: 0; font-size: 1.6rem; }
  header p { margin: 6px 0 0; opacity: .85; }
  main { max-width: 820px; margin: 0 auto; padding: 24px 16px 48px; }
  h2 { color: var(--heading); font-size: 1.15rem; margin-top: 32px; }
  ul { padding-left: 22px; }
  li { margin: 4px 0; }
  .box { background: #fff; border-left: 4px solid var(--heading); padding: 14px 18px; border-radius: 6px; }
  footer { background: var(--footer); color: #cfdde2; text-align: center; padding: 20px 16px; font-size: .9rem; }
  a { color: var(--heading); }
</style>
</head>
<body>
<header>
  <h1>${title}</h1>
  <p>${updated}</p>
</header>
<main>${body}
</main>
<footer>© 2026 ALWAYS ROADWAYS PRIVATE LIMITED (Tiles Drop)</footer>
</body>
</html>`;
}
