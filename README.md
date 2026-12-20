# Pixel Office

Pixel Office में अपनी कंपनी चलाने के लिए एक पिक्सेल-आर्ट ऑफिस मिलता है। नई स्थापना में कोई नमूना कर्मचारी, ग्राहक, काम, ऑर्डर या बैलेंस नहीं है। भाषा मेनू से हिंदी और English चुन सकते हैं। AI के जवाब भी उसी भाषा में माँगे जाते हैं। पुराने ऑफिस में Español भी उपलब्ध है।

## Android पर Termux

Termux में ये कमांड चलाएँ।

```sh
pkg update
pkg install git nodejs-lts npm
cd "$HOME"
git clone https://github.com/rohitjangir9887-spec/pixel-office-new-.git
cd pixel-office-new-
test -f scripts/termux.sh || git switch --track origin/codex/termux-hindi-office
bash scripts/termux.sh
```

Chrome या अपने फ़ोन के ब्राउज़र में **http://127.0.0.1:8787** खोलें। Termux में सर्वर चालू रखें। अगली बार repo के फ़ोल्डर में `bash scripts/termux.sh --start` चलाएँ। अपडेट के लिए पहले सर्वर को Ctrl+C से रोकें, फिर `git pull --ff-only` और `bash scripts/termux.sh` चलाएँ। 8787 व्यस्त हो तो `PORT=8788 bash scripts/termux.sh --start` चलाकर **http://127.0.0.1:8788** खोलें।

## NVIDIA NIM सेटअप

1. NVIDIA Build पर अपने खाते से API key बनाएँ और इस्तेमाल करने वाले चैट मॉडल का पूरा ID देखें। [NVIDIA Build](https://build.nvidia.com/explore/discover)
2. ऐप में **मॉडल → API की सेव करें**। आप Termux में `NVIDIA_API_KEY` पर्यावरण चर से भी key दे सकते हैं।
3. **मॉडल सूची लोड करें**, फिर **AI टीम → AI एजेंट रखें** में नाम, भूमिका और मॉडल चुनें। सूची उपलब्ध न हो तो NVIDIA Build से मॉडल ID भर सकते हैं। मॉडल और अनुरोध की सीमा आपके NVIDIA खाते पर निर्भर हैं।
4. **ऑटोमैटिक मॉडल और समीक्षा** में अधिकतम दो अलग NIM बैकअप ID दर्ज करें। फ़ेल होने पर ऐप अगले मॉडल को आज़माएगा। उपलब्ध अलग मॉडल AI के परिणाम की समीक्षा कर सकते हैं। काम की स्थिति में मॉडल के प्रयास और पूरी हुई फ़ाइल में समीक्षा दिखती है।

इस ऐप का मॉडल endpoint `https://integrate.api.nvidia.com/v1` है। मौजूदा स्थापना अपडेट करते समय पुराने प्रदाता हटते हैं और उनके एजेंटों के लिए NVIDIA मॉडल फिर चुनना पड़ता है। NVIDIA API key ब्राउज़र में वापस नहीं भेजी जाती।

## अपना ऑफिस

- **बॉस की मेज़** में कंपनी और बॉस का नाम दर्ज करें। **काम** में अलग-अलग AI एजेंटों और कर्मचारियों को काम सौंपें। AI का काम स्टार्ट करें और उसकी स्थिति देखें। पूरा होने पर एजेंट फ़ाइल लेकर बॉस की मेज़ पर आता है। मेज़ से फ़ाइल खोलकर काम और मॉडल समीक्षा पढ़ें।
- **ग्राहक** में वास्तविक संपर्क और नोट रखें। किसी AI काम के लिए ग्राहक के नोट NVIDIA को भेजने का विकल्प अलग से चुनें। ग्राहक का संपर्क अपने आप मॉडल को नहीं भेजा जाता।
- **कर्मचारी** में स्टाफ, अकाउंटेंट और सुरक्षा गार्ड जोड़ें। कर्मचारी का पूरा किया हुआ काम बॉस दर्ज करके मेज़ पर भेज सकता है। गार्ड की ड्यूटी गेट पर दिखती है।
- **Aura** में कंपनी की कमाई, जमा और पहले से भुगतान की गई सैलरी का रेफ़रेंस दर्ज करें। Aura इस ऐप की बही है। बैंक या UPI में वास्तविक ट्रांसफर आपके पेमेंट ऐप से होता है। **कैफ़े** में कीमत या मुफ़्त आइटम सेट करें। दर्ज ऑर्डर की कीमत Aura बही से कटती है।
- **छुट्टी और गाड़ी** में बीमारी की छुट्टी, पूरे ऑफिस की छुट्टी, गाड़ियाँ और बुकिंग दर्ज करें। तारीखें और ऑफिस घड़ी भारतीय समय पर हैं।

## Desktop or development

Use Node.js 20.19+, 22.12+ or newer.

```sh
npm ci
npm run build
npm start
```

The production server listens on `http://127.0.0.1:8787`. For development, run `npm run dev` and open `http://localhost:5173`. Run `npm test` for the test suite.

| Variable | Use |
|---|---|
| `NVIDIA_API_KEY` | API key for NVIDIA NIM |
| `DATA_DIR` | Data directory, defaults to `data/` |
| `OFFICE_WORKSPACE` | Working folder for agents with approved device tools |
| `HOST` / `PORT` | Server address, defaults to `127.0.0.1:8787` |
| `OFFICE_ALLOWED_ORIGINS` | Explicit extra origins for a trusted proxy |

Back up `data/office.json`, `data/business.json` and `data/looks/` privately. This deployment is a personal, owner-operated office. Staff records are managed by the owner. The local app does not have separate staff logins. Keep the server local or behind your own authentication if you need remote access. Device tools use the Termux or desktop server user's permissions. Writes and commands prompt for permission before running.

Original Pixel Office project and artwork by [Gonzalo Rocca](https://github.com/gonzalonicolasr/pixel-office). This fork is distributed under the [MIT license](LICENSE).
