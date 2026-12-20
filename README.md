# tic tac toe

Laro na pwedeng **solo/offline** o **online** laban sa katrabaho mo. Walang server na kailangan. Dumidiretso ang mga galaw sa pagitan ng dalawang browser.

## Piliin kung ano ang gusto mo

| Gusto ko… | Gawin ito |
|---|---|
| Maglaro mag-isa o kasama ang katabi ko sa iisang device | I-double-click ang `index.html`. Tapos na. |
| Makalaban ang katrabaho ko online, **mabilis lang, ngayon na** | [Option A: Dev Tunnel](#option-a--dev-tunnel-pinakamabilis) |
| Makalaban ang katrabaho ko online, **laging may link** | [Option B: GitHub Pages](#option-b--github-pages-laging-online) |

## Chess

Sa lobby, piliin ang **Chess** upang maglaro sa isang 8×8 board. Available ito sa offline mode laban sa kasalo o computer. Pumili ng piraso, pagkatapos ay pumili ng legal na square para ilipat ito.

---

## Paano maglaro online (para sa lahat)

**Host (ikaw):**
1. Buksan ang link ng laro.
2. Piliin ang **Online** → pindutin ang **Start** → **Host Game**.
3. Pindutin ang **Copy invite link** at ipadala sa katrabaho mo.

**Kalaban:**
1. Buksan ang invite link at pindutin ang **OK**. New players will set up a profile and press **Save** before joining.
2. Kung wala ang link, pwede niyang ilagay ang 5-letrang **room code** (halimbawa `K7M2P`) sa **Join**.

Ikaw si **X**, siya si **O**. Habang naglalaro, makikita ninyo ang dp at pangalan ng isa't isa.
Kapag tabla, awtomatikong magsisimula ang bagong round makalipas ang ilang sandali.
Kapag umalis ang kalaban o naputol ang koneksyon, babalik ka sa online lobby at makikita mo ang abiso.

Pwede ring piliin ang **Timed** sa setup bago magsimula, at pumili ng **15, 30, o 60 segundo** bawat turn. Kapag naubos ang oras, panalo sa round ang kalaban. Sa online game, susundin ng lahat ang timer mode at oras na pinili ng host.

May sound effect sa mga pindot at galaw, at magkakaibang tunog para sa panalo, talo, tabla, at pag-alis ng kalaban.

May **voice chat** din sa kaliwang panel habang online game. Pindutin ang **Start voice** at payagan ang microphone; kailangang tanggapin ng kalaban ang tawag kung hindi pa siya nag-start ng voice chat. Pwede mong i-mute ang mic o piliin ang **Leave voice** anumang oras. Hindi bubuksan ang microphone hangga't hindi mo ito pinipindot.

Habang bukas ang page, pana-panahong sinusuri ng laro kung may bagong code. Kapag may update, may lalabas na abiso na may **i-refresh** o **mamaya**; hindi awtomatikong ire-reload ang page para hindi maputol ang kasalukuyang laro.


---

## Option A — VS Code Port Forwarding (pinakamabilis)

Hindi ito permanenteng deployment: tumatakbo ang laro sa PC mo, at gumagawa ang VS Code ng public link papunta rito gamit ang **Ports** panel. Kailangang bukas ang VS Code at tumatakbo ang server habang naglalaro.

### Sa tuwing maglalaro
1. Sa VS Code, piliin ang **File → Open Folder...** at buksan ang folder ng laro.
2. Buksan ang terminal sa VS Code: **Terminal → New Terminal**.
3. Sa terminal, patakbuhin ang server:

```bash
node serve.js
```

Makikita mo ang mensaheng `tic tac toe running at http://localhost:8080`. **Huwag isara ang terminal**—kapag itinigil mo ang server (halimbawa, `Ctrl+C`), mawawala ang link.

4. Buksan ang **Ports** tab sa panel sa ibaba ng VS Code. Kung hindi ito nakikita, piliin ang **View → Terminal**, pagkatapos ay **Ports**.
5. Tingnan kung nasa Ports list na ang `8080`. Kung naroon na, **huwag i-forward ulit**—gamitin ang kasalukuyang entry. Kung wala pa, piliin ang **Forward a Port**, ilagay ang `8080`, at pindutin ang Enter.
6. Sa listahan ng Ports, hanapin ang `8080` at palitan ang **Port Visibility** nito sa **Public**. Kung tinanong ka ng VS Code na mag-sign in, mag-sign in para magamit ang port forwarding.
7. Kopyahin o buksan ang **Forwarded Address** para sa port `8080`. Gamitin ang forwarded link—hindi `localhost`—para buksan ang laro.
8. Sa binuksang laro, piliin ang **Online → Start → Host Game**. Ipadala sa katrabaho mo ang **invite link** na ipapakita ng laro.

> Kung lumabas ang `node is not recognized` o katulad nito, i-install ang Node.js LTS mula sa https://nodejs.org, isara at buksan muli ang VS Code, at ulit-ulitin ang mga hakbang. Para manatiling online, panatilihing bukas ang VS Code, server terminal, PC, at forwarded port.

---

## Option B — GitHub Pages (laging online)

Walang kailangang patakbuhin sa PC mo. Isang link na pwedeng gamitin kahit kailan.

### Pinakamadali: sa website lang (walang git)
1. Pumunta sa https://github.com/new, maglagay ng pangalan (halimbawa `tictactoe`), piliin ang **Public**, tapos **Create repository**.
2. Pindutin ang **uploading an existing file** at i-drag ang mga ito:
   `index.html`, `style.css`, `script.js`, `config.js`, `favicon.svg`, `AlmostAlmost-4x.gif`, `GIGACHAD-4x.gif`, `NOOOO-4x.gif`, `gg-4x.gif`
3. Pindutin ang **Commit changes**.
4. Pumunta sa **Settings → Pages**. Sa **Source**, piliin ang **Deploy from a branch**, branch **main**, folder **/ (root)**, tapos **Save**.
5. Maghintay ng mga 1 minuto. Lalabas ang link: `https://<username>.github.io/<repo>/`

### Kung gumagamit ka ng git
```bash
git init
git add index.html style.css script.js config.js favicon.svg AlmostAlmost-4x.gif GIGACHAD-4x.gif NOOOO-4x.gif gg-4x.gif
git commit -m "tic tac toe"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
Tapos sundin ang hakbang 4 at 5 sa itaas.

> Kailangang **Public** ang repo kung libre ang GitHub account mo.

---

## Profile mo (dp at pangalan)

- Lalabas ang welcome screen sa tuwing bubuksan ang laro. Pindutin ang **OK**; new players will set up a profile before starting. Sa unang setup, kailangang palitan ang default na display name; optional ang avatar. Pindutin ang chip sa kanang taas anumang oras para baguhin ang profile.
- Pumili ng emoji at kulay, o **Upload photo** para sa sarili mong dp.
- Naka-save ito sa browser mo, kaya hindi mo na uulitin.

## Ano ang badge sa ilalim ng title?

Ipinapakita nito kung saan tumatakbo ang laro. I-hover ito para sa detalye.

| Badge | Ibig sabihin | Pwede bang sumali ang katrabaho? |
|---|---|---|
| 🟣 Dev Tunnel | Nasa VS Code Port Forwarding / Dev Tunnel | Oo |
| 🟢 GitHub Pages / Codespaces | Nasa GitHub | Oo |
| 🔵 Custom host | Ibang website | Oo |
| 🟡 Local (this PC) / Local network / Local file | Ikaw (o ang Wi-Fi mo) lang ang makakabukas | **Hindi** |

Kung 🟡 ang badge, buksan muna ang laro gamit ang Dev Tunnel o GitHub Pages link bago mag-imbita.

---

## May problema?

| Problema | Gawin ito |
|---|---|
| VS Code: `Unable to forward localhost:8080. The host may not be available or that remote port may already be forwarded.` | Tingnan muna kung may `8080` na sa **Ports** list. Kung mayroon, gamitin ang **Forwarded Address** nito at huwag mag-forward ulit. Kung wala, tiyaking bukas pa ang server terminal at nakita mo ang `tic tac toe running at http://localhost:8080`. Subukan buksan ang `http://localhost:8080` sa browser sa PC mo; kapag hindi ito bumukas, patakbuhin ulit ang `node serve.js` mula sa folder ng laro. Pagkatapos, subukang i-forward ang `8080` ulit. |
| VS Code log: `authorization_pending` o humihingi ng GitHub device code | Normal na naghihintay ang VS Code habang hindi pa naaaprubahan ang sign-in. Buksan ang `https://github.com/login/device`, ilagay ang bagong code na ipinapakita ng VS Code, at aprubahan ang access. Huwag ibahagi ang code kaninuman. Kung expired na ito o patuloy pa ring naghihintay pagkatapos mag-sign in, kanselahin ang pag-forward at subukan ulit para makakuha ng bagong code. |
| Walang makapasok sa invite link ko | Tingnan ang badge. Kung 🟡, hindi iyan pwedeng buksan ng iba. Gamitin ang forwarded link mula sa VS Code Ports panel o ang `.github.io` link. |
| Hindi mabuksan ng kalaban ang forwarded link | Siguraduhing **Public** ang visibility ng forwarded port at bukas pa ang VS Code at server terminal. |
| "Room not found" | Mali ang code, o isinara na ng host ang laro. Ipa-**Host Game** ulit. |
| "Could not connect" pagkalipas ng 15 segundo | Hinaharang ng network (madalas sa opisina) ang direktang koneksyon. Subukan ang phone hotspot para sa isa sa inyo, o magdagdag ng **TURN server** sa `config.js` (may tagubilin sa loob ng file). |
| "Cannot reach the matchmaking server" | Walang internet, o hinaharang ng firewall ang `0.peerjs.com`. |
| Walang nagbabago pagkatapos kong palitan ang code | I-refresh ang page gamit ang **Ctrl+Shift+R**. |
| Hindi gumagana ang dp upload | Gumamit ng JPG o PNG. Hindi lahat ng browser ay nakakabasa ng HEIC. |

---

## Mga file

| File | Para saan |
|---|---|
| `index.html`, `style.css`, `script.js` | Ang laro mismo |
| `config.js` | Setting ng koneksyon para sa online play (STUN/TURN) |
| `serve.js` | Maliit na server para sa VS Code Port Forwarding option |
| `favicon.svg` | Icon na ipinapakita sa browser tab |
| `AlmostAlmost-4x.gif`, `GIGACHAD-4x.gif`, `NOOOO-4x.gif`, `gg-4x.gif` | Reaction GIFs para sa near-win, resulta, at GG ng parehong player |
| `README.md` | Ang gabay na ito |
