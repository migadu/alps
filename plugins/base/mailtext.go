package alpsbase

import "strings"

// The words of the message that tells an account's owner of codes refused at
// the second step of a sign-in (see second_factor_notice.go), in the user's
// language. They are here and not in the frontend's dictionaries because the
// server writes the message.
//
// lead takes the account's address and footer the installation's name.
type noticeWords struct {
	subject   string
	lead      string
	when      string
	from      string
	browser   string
	wasYou    string
	wasNotYou string
	footer    string
}

var noticeDictionaries = map[string]noticeWords{
	"en": {
		subject:   "A sign-in to your mailbox was stopped at the second step",
		lead:      "Someone signed in to %s with the correct password and was then stopped at the second step: the codes entered were wrong.",
		when:      "Time",
		from:      "IP address",
		browser:   "Browser",
		wasYou:    "If this was you, there is nothing you need to do.",
		wasNotYou: "If it was not you, someone else knows your password. Change it now. The second step kept them out of the webmail, but it does not protect other mail programs, which sign in with the password alone.",
		footer:    "%s placed this message in your inbox. You get at most one such message a day.",
	},
	"ar": {
		subject:   "تم إيقاف تسجيل دخول إلى بريدك عند الخطوة الثانية",
		lead:      "سجّل شخص ما الدخول إلى %s بكلمة المرور الصحيحة ثم أُوقف عند الخطوة الثانية: الرموز التي أُدخلت كانت خاطئة.",
		when:      "الوقت",
		from:      "عنوان IP",
		browser:   "المتصفح",
		wasYou:    "إذا كنت أنت من فعل ذلك، فلا حاجة إلى أي إجراء.",
		wasNotYou: "إذا لم تكن أنت، فهناك شخص آخر يعرف كلمة مرورك. غيّرها الآن. الخطوة الثانية منعته من دخول بريد الويب، لكنها لا تحمي برامج البريد الأخرى التي تسجّل الدخول بكلمة المرور وحدها.",
		footer:    "وضع %s هذه الرسالة في صندوق الوارد. تصلك رسالة واحدة من هذا النوع في اليوم على الأكثر.",
	},
	"da": {
		subject:   "Et login til din postkasse blev stoppet ved andet trin",
		lead:      "Nogen loggede ind på %s med den rigtige adgangskode og blev derefter stoppet ved andet trin: de indtastede koder var forkerte.",
		when:      "Tidspunkt",
		from:      "IP-adresse",
		browser:   "Browser",
		wasYou:    "Hvis det var dig, behøver du ikke at gøre noget.",
		wasNotYou: "Hvis det ikke var dig, kender en anden din adgangskode. Skift den nu. Det andet trin holdt vedkommende ude af webmailen, men det beskytter ikke andre mailprogrammer, som logger ind med adgangskoden alene.",
		footer:    "%s har lagt denne besked i din indbakke. Du får højst én sådan besked om dagen.",
	},
	"de": {
		subject:   "Eine Anmeldung an Ihrem Postfach wurde beim zweiten Schritt gestoppt",
		lead:      "Jemand hat sich mit dem richtigen Passwort bei %s angemeldet und wurde dann beim zweiten Schritt gestoppt: Die eingegebenen Codes waren falsch.",
		when:      "Zeit",
		from:      "IP-Adresse",
		browser:   "Browser",
		wasYou:    "Wenn Sie das waren, müssen Sie nichts tun.",
		wasNotYou: "Wenn Sie das nicht waren, kennt jemand anderes Ihr Passwort. Ändern Sie es jetzt. Der zweite Schritt hat den Zugang zum Webmail verhindert, schützt aber keine anderen E-Mail-Programme, die sich nur mit dem Passwort anmelden.",
		footer:    "%s hat diese Nachricht in Ihren Posteingang gelegt. Sie erhalten höchstens eine solche Nachricht pro Tag.",
	},
	"es": {
		subject:   "Se detuvo un inicio de sesión en tu buzón en el segundo paso",
		lead:      "Alguien inició sesión en %s con la contraseña correcta y fue detenido en el segundo paso: los códigos introducidos eran incorrectos.",
		when:      "Hora",
		from:      "Dirección IP",
		browser:   "Navegador",
		wasYou:    "Si fuiste tú, no tienes que hacer nada.",
		wasNotYou: "Si no fuiste tú, otra persona conoce tu contraseña. Cámbiala ahora. El segundo paso le impidió entrar en el correo web, pero no protege otros programas de correo, que inician sesión solo con la contraseña.",
		footer:    "%s ha dejado este mensaje en tu bandeja de entrada. Recibirás como máximo un mensaje de este tipo al día.",
	},
	"fr": {
		subject:   "Une connexion à votre boîte aux lettres a été arrêtée à la seconde étape",
		lead:      "Quelqu'un s'est connecté à %s avec le bon mot de passe, puis a été arrêté à la seconde étape : les codes saisis étaient incorrects.",
		when:      "Heure",
		from:      "Adresse IP",
		browser:   "Navigateur",
		wasYou:    "Si c'était vous, vous n'avez rien à faire.",
		wasNotYou: "Si ce n'était pas vous, quelqu'un d'autre connaît votre mot de passe. Changez-le maintenant. La seconde étape l'a empêché d'entrer dans le webmail, mais elle ne protège pas les autres logiciels de messagerie, qui se connectent avec le mot de passe seul.",
		footer:    "%s a placé ce message dans votre boîte de réception. Vous recevez au plus un message de ce type par jour.",
	},
	"hi": {
		subject:   "आपके मेलबॉक्स में एक साइन-इन दूसरे चरण पर रोक दिया गया",
		lead:      "किसी ने सही पासवर्ड से %s में साइन इन किया और फिर उसे दूसरे चरण पर रोक दिया गया: दर्ज किए गए कोड गलत थे।",
		when:      "समय",
		from:      "IP पता",
		browser:   "ब्राउज़र",
		wasYou:    "अगर यह आप थे, तो आपको कुछ करने की ज़रूरत नहीं है।",
		wasNotYou: "अगर यह आप नहीं थे, तो कोई और आपका पासवर्ड जानता है। इसे अभी बदलें। दूसरे चरण ने उन्हें वेबमेल से बाहर रखा, लेकिन यह दूसरे मेल प्रोग्रामों की रक्षा नहीं करता, जो केवल पासवर्ड से साइन इन करते हैं।",
		footer:    "%s ने यह संदेश आपके इनबॉक्स में रखा है। आपको ऐसा संदेश दिन में अधिकतम एक बार मिलता है।",
	},
	"id": {
		subject:   "Proses masuk ke kotak surat Anda dihentikan pada langkah kedua",
		lead:      "Seseorang masuk ke %s dengan sandi yang benar, lalu dihentikan pada langkah kedua: kode yang dimasukkan salah.",
		when:      "Waktu",
		from:      "Alamat IP",
		browser:   "Peramban",
		wasYou:    "Jika itu Anda, tidak ada yang perlu dilakukan.",
		wasNotYou: "Jika bukan Anda, orang lain mengetahui sandi Anda. Ganti sekarang. Langkah kedua mencegahnya masuk ke webmail, tetapi tidak melindungi program email lain, yang masuk hanya dengan sandi.",
		footer:    "%s menaruh pesan ini di kotak masuk Anda. Anda menerima paling banyak satu pesan seperti ini per hari.",
	},
	"it": {
		subject:   "Un accesso alla tua casella è stato fermato al secondo passaggio",
		lead:      "Qualcuno ha effettuato l'accesso a %s con la password corretta ed è stato poi fermato al secondo passaggio: i codici inseriti erano errati.",
		when:      "Ora",
		from:      "Indirizzo IP",
		browser:   "Browser",
		wasYou:    "Se eri tu, non devi fare nulla.",
		wasNotYou: "Se non eri tu, qualcun altro conosce la tua password. Cambiala subito. Il secondo passaggio gli ha impedito di entrare nella webmail, ma non protegge gli altri programmi di posta, che accedono con la sola password.",
		footer:    "%s ha messo questo messaggio nella tua posta in arrivo. Ricevi al massimo un messaggio di questo tipo al giorno.",
	},
	"ja": {
		subject:   "メールボックスへのログインが2段階目で止められました",
		lead:      "誰かが正しいパスワードで %s にログインし、2段階目で止められました。入力されたコードが間違っていました。",
		when:      "日時",
		from:      "IPアドレス",
		browser:   "ブラウザ",
		wasYou:    "ご自身の操作であれば、何もする必要はありません。",
		wasNotYou: "ご自身の操作でない場合、他の誰かにパスワードを知られています。今すぐパスワードを変更してください。2段階認証によってWebメールへの侵入は防がれましたが、パスワードだけでログインする他のメールソフトは保護されません。",
		footer:    "このメッセージは %s が受信トレイに入れました。この種のメッセージは多くても1日に1通です。",
	},
	"ko": {
		subject:   "메일함 로그인이 두 번째 단계에서 차단되었습니다",
		lead:      "누군가 올바른 비밀번호로 %s에 로그인한 뒤 두 번째 단계에서 차단되었습니다. 입력한 코드가 올바르지 않았습니다.",
		when:      "시간",
		from:      "IP 주소",
		browser:   "브라우저",
		wasYou:    "본인이었다면 아무것도 하지 않아도 됩니다.",
		wasNotYou: "본인이 아니었다면 다른 사람이 비밀번호를 알고 있는 것입니다. 지금 변경하세요. 두 번째 단계가 웹메일 접근은 막았지만, 비밀번호만으로 로그인하는 다른 메일 프로그램은 보호하지 못합니다.",
		footer:    "%s에서 이 메시지를 받은편지함에 넣었습니다. 이런 메시지는 하루에 최대 한 통만 받습니다.",
	},
	"nl": {
		subject:   "Een aanmelding bij je postvak is bij de tweede stap tegengehouden",
		lead:      "Iemand heeft zich met het juiste wachtwoord aangemeld bij %s en is daarna bij de tweede stap tegengehouden: de ingevoerde codes waren onjuist.",
		when:      "Tijd",
		from:      "IP-adres",
		browser:   "Browser",
		wasYou:    "Als jij dit was, hoef je niets te doen.",
		wasNotYou: "Als jij dit niet was, kent iemand anders je wachtwoord. Wijzig het nu. De tweede stap hield diegene buiten de webmail, maar beschermt geen andere mailprogramma's, die zich met alleen het wachtwoord aanmelden.",
		footer:    "%s heeft dit bericht in je inbox gezet. Je krijgt hoogstens één zo'n bericht per dag.",
	},
	"pt": {
		subject:   "Um início de sessão na sua caixa de correio foi travado no segundo passo",
		lead:      "Alguém iniciou sessão em %s com a palavra-passe correta e foi depois travado no segundo passo: os códigos introduzidos estavam errados.",
		when:      "Hora",
		from:      "Endereço IP",
		browser:   "Navegador",
		wasYou:    "Se esta tentativa foi sua, não precisa de fazer nada.",
		wasNotYou: "Se não foi sua, outra pessoa conhece a sua palavra-passe. Altere-a agora. O segundo passo impediu a entrada no webmail, mas não protege outros programas de correio, que iniciam sessão apenas com a palavra-passe.",
		footer:    "%s colocou esta mensagem na sua caixa de entrada. Recebe no máximo uma mensagem destas por dia.",
	},
	"pt-BR": {
		subject:   "Um login na sua caixa de correio foi barrado na segunda etapa",
		lead:      "Alguém fez login em %s com a senha correta e depois foi barrado na segunda etapa: os códigos digitados estavam errados.",
		when:      "Horário",
		from:      "Endereço IP",
		browser:   "Navegador",
		wasYou:    "Se foi você, não é preciso fazer nada.",
		wasNotYou: "Se não foi você, outra pessoa sabe a sua senha. Altere-a agora. A segunda etapa impediu a entrada no webmail, mas não protege outros programas de e-mail, que fazem login apenas com a senha.",
		footer:    "%s colocou esta mensagem na sua caixa de entrada. Você recebe no máximo uma mensagem como esta por dia.",
	},
	// Serbian in Cyrillic; "sr" is Serbian in Latin script, as in the
	// frontend's dictionaries.
	"rs": {
		subject:   "Пријава на ваше сандуче заустављена је на другом кораку",
		lead:      "Неко се пријавио на %s исправном лозинком и затим је заустављен на другом кораку: унети кодови су били погрешни.",
		when:      "Време",
		from:      "IP адреса",
		browser:   "Прегледач",
		wasYou:    "Ако сте то били ви, не треба ништа да радите.",
		wasNotYou: "Ако то нисте били ви, неко други зна вашу лозинку. Промените је одмах. Други корак му није дозволио улаз у веб-пошту, али не штити друге програме за пошту, који се пријављују само лозинком.",
		footer:    "%s је ставио ову поруку у ваше пријемно сандуче. Добијате највише једну овакву поруку дневно.",
	},
	"ru": {
		subject:   "Вход в ваш почтовый ящик остановлен на втором шаге",
		lead:      "Кто-то вошёл в %s с правильным паролем и был остановлен на втором шаге: введённые коды оказались неверными.",
		when:      "Время",
		from:      "IP-адрес",
		browser:   "Браузер",
		wasYou:    "Если это были вы, ничего делать не нужно.",
		wasNotYou: "Если это были не вы, ваш пароль знает кто-то ещё. Смените его сейчас. Второй шаг не пустил его в веб-почту, но он не защищает другие почтовые программы, которые входят только по паролю.",
		footer:    "%s поместил это сообщение в вашу папку «Входящие». Вы получаете не более одного такого сообщения в день.",
	},
	"sr": {
		subject:   "Prijava na vaše sanduče zaustavljena je na drugom koraku",
		lead:      "Neko se prijavio na %s ispravnom lozinkom i zatim je zaustavljen na drugom koraku: uneti kodovi su bili pogrešni.",
		when:      "Vreme",
		from:      "IP adresa",
		browser:   "Pregledač",
		wasYou:    "Ako ste to bili vi, ne treba ništa da radite.",
		wasNotYou: "Ako to niste bili vi, neko drugi zna vašu lozinku. Promenite je odmah. Drugi korak mu nije dozvolio ulaz u veb-poštu, ali ne štiti druge programe za poštu, koji se prijavljuju samo lozinkom.",
		footer:    "%s je stavio ovu poruku u vaše prijemno sanduče. Dobijate najviše jednu ovakvu poruku dnevno.",
	},
	"sv": {
		subject:   "En inloggning till din brevlåda stoppades i det andra steget",
		lead:      "Någon loggade in på %s med rätt lösenord men stoppades sedan i det andra steget: koderna som angavs var fel.",
		when:      "Tid",
		from:      "IP-adress",
		browser:   "Webbläsare",
		wasYou:    "Om det var du behöver du inte göra något.",
		wasNotYou: "Om det inte var du känner någon annan till ditt lösenord. Byt det nu. Det andra steget höll personen utanför webbmejlen, men det skyddar inte andra e-postprogram, som loggar in med bara lösenordet.",
		footer:    "%s har lagt det här meddelandet i din inkorg. Du får högst ett sådant meddelande om dagen.",
	},
	"tr": {
		subject:   "Posta kutunuzdaki bir oturum açma girişimi ikinci adımda durduruldu",
		lead:      "Birisi %s hesabında doğru parolayla oturum açtı ve ardından ikinci adımda durduruldu: girilen kodlar yanlıştı.",
		when:      "Zaman",
		from:      "IP adresi",
		browser:   "Tarayıcı",
		wasYou:    "Bu sizseniz bir şey yapmanıza gerek yok.",
		wasNotYou: "Bu siz değilseniz parolanızı başka biri biliyor. Şimdi değiştirin. İkinci adım onu webmail'e sokmadı, ancak yalnızca parolayla oturum açan diğer e-posta programlarını korumaz.",
		footer:    "%s bu iletiyi gelen kutunuza koydu. Bu tür iletilerden günde en fazla bir tane alırsınız.",
	},
	"zh-Hans": {
		subject:   "一次登录您邮箱的尝试在第二步被拦下",
		lead:      "有人使用正确的密码登录了 %s，随后在第二步被拦下：输入的验证码不正确。",
		when:      "时间",
		from:      "IP 地址",
		browser:   "浏览器",
		wasYou:    "如果是您本人，则无需任何操作。",
		wasNotYou: "如果不是您本人，说明有其他人知道您的密码。请立即修改。第二步阻止了对方进入网页邮箱，但它不保护其他仅凭密码登录的邮件程序。",
		footer:    "%s 将此邮件放入了您的收件箱。此类邮件每天最多一封。",
	},
	"zh-Hant": {
		subject:   "一次登入您信箱的嘗試在第二步被攔下",
		lead:      "有人使用正確的密碼登入了 %s，隨後在第二步被攔下：輸入的驗證碼不正確。",
		when:      "時間",
		from:      "IP 位址",
		browser:   "瀏覽器",
		wasYou:    "如果是您本人，則無需任何操作。",
		wasNotYou: "如果不是您本人，表示有其他人知道您的密碼。請立即變更。第二步阻止了對方進入網頁信箱，但它不保護其他僅憑密碼登入的郵件程式。",
		footer:    "%s 將此郵件放入了您的收件匣。此類郵件每天最多一封。",
	},
}

// noticeWordsFor is the dictionary for the language the user chose in
// settings, in whatever case it was written: its own, else that of the
// language without its region, else English, as for an account that chose
// none.
func noticeWordsFor(lang string) noticeWords {
	find := func(code string) (noticeWords, bool) {
		for name, words := range noticeDictionaries {
			if strings.EqualFold(name, code) {
				return words, true
			}
		}
		return noticeWords{}, false
	}
	if words, ok := find(lang); ok {
		return words
	}
	if i := strings.IndexAny(lang, "-_"); i > 0 {
		if words, ok := find(lang[:i]); ok {
			return words
		}
	}
	return noticeDictionaries["en"]
}
