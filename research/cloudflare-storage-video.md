# Cloudflare Storage Limits & Hosting Options for Large Course Files and 1-Hour HD Videos

**Research Ticket:** [teacherrobcavill-crypto/student-study-guide#14](https://github.com/teacherrobcavill-crypto/student-study-guide/issues/14)  
**Date:** December 4, 2026  
**Scope:** Primary-source limits, pricing, and trade-offs across Cloudflare Pages, Cloudflare R2, Cloudflare Stream, unlisted YouTube, Google Drive, and Vimeo for hosting (a) large DAW templates, Logic Pro projects, audio stems, and PDFs, and (b) up-to-1-hour HD teaching videos embedded in a zero-build static HTML study guide.

---

## Executive Summary & Recommendations

1. **Static site & small assets (< 25 MiB) → Cloudflare Pages (Free):** Unlimited static bandwidth and requests, up to 20,000 files, **25 MiB hard per-file limit**. Keep HTML/CSS/JS, images, and small PDFs/audio clips in Pages.
2. **Large downloadable course files (DAW templates, zipped Logic projects, WAV stems, large PDFs) → Cloudflare R2 (Standard):** **10 GB-month free** + 1M Class A + 10M Class B ops/month, then **\$0.015/GB-month**, with **\$0 egress forever** and objects up to **5 TiB**. Connect a **custom domain** (not the rate-limited `r2.dev` dev URL) so a full classroom can download simultaneously without `429` throttling.
3. **1-hour HD teaching videos → Recommended tiers based on budget & school firewall constraints:**
   - **Best classroom UX & school-network reliability (paid): Cloudflare Stream** — **\$5 / 1,000 min stored/month** + **\$1 / 1,000 min delivered** (no free tier). For 15 × 1-hour lessons (900 min stored) and ~7,200 min/month watched, total cost is **~\$12.20/month**. Automatic 1080p adaptive bitrate (HLS/DASH), built-in AI captions, ad-free static `<iframe>`, domain-level `allowedOrigins` hotlink protection, and rarely blocked by school filters.
   - **Lowest-cost paid self-hosted fallback (no ABR): Cloudflare R2 + HTML5 `<video>`** — **\$0.15–\$0.40/month** for 20–35 GB of 1080p MP4s, \$0 egress, highest school-network pass-through (your own domain), but **no adaptive bitrate** (students on slow Wi-Fi buffer on a single fixed bitrate) and manual captioning (`.vtt`).
   - **Free option (if school network allows it): Unlisted YouTube (`youtube-nocookie.com`)** — **\$0**, 12-hour / 256 GB max upload (phone-verified account), best-in-class ABR and auto-captions, simple `<iframe>`. **Major caveat:** frequently blocked or filtered by K–12/FE school firewalls and Google Workspace Restricted Mode.
   - **Avoid for embedded video: Google Drive** — undocumented 24-hour per-file playback limits trigger *"The number of allowed playbacks has been exceeded"* when a class watches the same video.
   - **Flat-rate alternative: Vimeo** — Free tier is capped at **3 GB managed storage** for embeddable/unlisted videos (too small for 1-hour HD lessons). **Creator (\$9/mo annual, 50 GB managed)** works if unlisted links suffice; **Core (\$24.50/mo annual, 500 GB managed)** is required for domain-level embed privacy.

---

## 1. Current Cloudflare Account Inspection

Inspected via the connected Cloudflare MCP session on 2026-12-04:

- **Authenticated user:** `teacherrobcavill@gmail.com` (`user:611145761e6e3a41f0ce203ecd272621`)
- **Account:** `Teacherrobcavill@gmail.com's Account` (`id: 15c2977e272cb346d2fd1e4aeb0e4db4`, type: `standard`)
- **Product/subscription inspection:** Read queries to `/subscriptions`, `/pages/projects`, `/r2/buckets`, `/stream/storage-usage`, and `/zones` returned **HTTP 403** because the current MCP OAuth token was not granted `billing:read`, `page.read`, `workers-r2.read`, `stream.read`, or `zone.read` scopes. Verify enabled add-ons (R2, Stream) and active DNS zones directly in the Cloudflare Dashboard (or reconnect with those scopes when provisioning).

---

## 2. Cloudflare Pages Limits

Source: [Cloudflare Pages — Limits](https://developers.cloudflare.com/pages/platform/limits/) (updated Nov 28, 2026) and [Cloudflare Pages — Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

| Limit | Free Plan | Pro / Business | Notes |
| --- | --- | --- | --- |
| **Max single file size** | **25 MiB** | **25 MiB** | Hard limit across all plans. Cloudflare's docs explicitly recommend R2 + public bucket/custom domain for larger files. |
| **Max files per site** | **20,000** | **100,000** (with `PAGES_WRANGLER_MAJOR_VERSION=4`) | Direct Upload drag-and-drop caps at 1,000 files; Git / Wrangler CLI supports 20,000. |
| **Static bandwidth & requests** | **Unlimited** | **Unlimited** | No per-GB egress fees for static assets. Pages Functions count toward Workers quotas (Free: 100k req/day). |
| **Builds** | 500 / month (1 concurrent) | 5,000 / 20,000 per month | 20-minute build timeout. |
| **Custom domains** | 100 / project | 250 / 500 per project | — |
| **Projects per account** | 100 | 100 | Separate from Workers project limit. |

**Implication:** Cloudflare Pages cannot store zipped Logic Pro projects (often 50 MB–2 GB), uncompressed WAV stem packs, or 1-hour HD videos (typically 1–4 GB).

---

## 3. Cloudflare R2 (Large DAW Templates, Stems, PDFs)

Sources: [Cloudflare R2 — Pricing](https://developers.cloudflare.com/r2/pricing/) (updated Oct 30, 2026), [Cloudflare R2 — Limits](https://developers.cloudflare.com/r2/platform/limits/) (updated Dec 1, 2026), [Cloudflare R2 — Public Buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) (updated Nov 12, 2026).

### Free Tier & Standard Pricing

| Dimension | Free Tier (Monthly, Standard Only) | Paid Beyond Free Tier (Standard) | Infrequent Access (No Free Tier) |
| --- | --- | --- | --- |
| **Storage** | **10 GB-month** | **\$0.015 / GB-month** | \$0.01 / GB-month (30-day min duration) |
| **Class A ops** (writes/lists: `PutObject`, multipart, `ListObjects`) | **1 million / month** | **\$4.50 / million** | \$9.00 / million |
| **Class B ops** (reads: `GetObject`, `HeadObject`) | **10 million / month** | **\$0.36 / million** | \$0.90 / million |
| **Data retrieval** | None | **None** | \$0.01 / GB |
| **Egress (Internet data transfer)** | **Free (\$0)** | **Free (\$0)** | **Free (\$0)** |
| **Delete ops** | Free | Free | Free |

*Note: Billable units round up (e.g., 10.1 GB stored = 11 GB-month → 1 billable GB = \$0.015). Enabling R2 requires a payment method on Cloudflare even if usage stays within the free tier. Use **Standard** storage (not Infrequent Access) for active course downloads.*

### Technical Limits & Production Delivery Requirements

- **Max object size:** **5 TiB** (5 GiB single-part upload; up to 4.995 TiB via multipart upload, max 10,000 parts).
- **Storage & object count per bucket:** Unlimited (up to 100,000 buckets included per account).
- **Account bandwidth:** Default **100 Gbps upload / 100 Gbps download**.
- **Public access (`r2.dev` vs. Custom Domain):**
  - The managed `*.r2.dev` public development URL is **rate-limited (hundreds of req/s, throughput may be throttled, `429 Too Many Requests`)** and explicitly designated for **non-production testing only**.
  - For classroom downloads, attach a **Custom Domain** (e.g., `files.yourdomain.com`, up to 100 per bucket; requires the domain zone in the same Cloudflare account). Custom domains unlock production throughput, Cloudflare Cache, and optional Zero Trust Access / WAF rules.

### Classroom Cost Estimate (Course Downloads)

- **10 GB** of Logic templates, stems, and large PDFs → **\$0.00/month** (even if 100 students download everything weekly = ~400–2,000 Class B ops, well inside the 10M free tier, and \$0 egress).
- **50 GB** of course files → 40 billable GB × \$0.015 = **\$0.60/month**.
- **200 GB** of course files → 190 billable GB × \$0.015 = **\$2.85/month**.

---

## 4. Hosting 1-Hour HD Teaching Videos: 5-Way Comparison

### Side-by-Side Comparison

| Option | Pricing Model | Key Limits | Playback Quality & Features | School Network Friendliness | Zero-Build Static HTML Embed | Access / Privacy Controls |
| --- | --- | --- | --- | --- | --- | --- |
| **Cloudflare Stream** | **No free tier.** \$5 / 1,000 min stored/mo (prepaid) + \$1 / 1,000 min delivered (post-paid). Encoding & egress included. | Max **30 GB** upload per video (TUS resumable); 120 concurrent encodings. Storage billed by duration (rounded to second), not file size. | **1080p HD adaptive bitrate** (HLS/DASH), ad-free, no related videos, built-in **AI captions** (WebVTT, 13 languages), optional MP4 downloads. | **Very High.** Served from `customer-<CODE>.cloudflarestream.com`; not a social video site, rarely blocked. | Native `<iframe>` snippet (zero JS/build required). | Dashboard **`allowedOrigins`** domain lock (no backend needed); optional signed URLs via Worker. |
| **Cloudflare R2 Direct (`<video>`)** | **10 GB free**, then \$0.015/GB-mo; **\$0 egress**; 10M Class B reads/mo free. | **5 TiB** max object; 100 Gbps account bandwidth. Must use **custom domain** (not `r2.dev`). | **Single fixed bitrate** (no ABR unless manually HLS-encoded); browser native player; manual `.vtt` `<track>` captions; requires `faststart` MP4 encoding for smooth seeking. | **Highest.** Served from your own custom domain. | Native `<video controls preload="metadata" src="...">`. | Public URL or Cloudflare Access / WAF on custom domain. |
| **Unlisted YouTube** | **\$0** (free, unlimited storage & bandwidth). | Up to **12 hours or 256 GB** per video (after free phone verification; 15 min unverified). | **Up to 4K ABR**, excellent auto-captions, chapters, speed controls. Shows YouTube branding & same-channel suggestions (`rel=0`). | **Low–Medium.** Often blocked by school firewalls or **Google Workspace Restricted Mode** (unlisted videos frequently fail unless IT allowlists them). | `<iframe>` via `youtube-nocookie.com` (must send HTTP `Referer` or playback fails with **Error 153**). | Security by obscurity only (anyone with link can view/re-embed; domain restriction requires Content Manager). |
| **Google Drive Embed** | **\$0** (15 GB shared personal quota, or school Workspace quota). | Files up to **5 TB**; Drive web player caps at **1080p**. **Undocumented 24h playback quota per file.** | 1080p transcoding, basic Drive player. **Breaks under class load** (*"number of allowed playbacks has been exceeded"* for 24h). | **Medium–High** (if school uses Google Workspace), but cross-site cookie blocking breaks `/preview` embeds for non-signed-in students. | `<iframe src="https://drive.google.com/file/d/<ID>/preview">` (fragile). | Google sharing permissions (public link or domain-restricted). |
| **Vimeo (2026 Plans)** | **Free:** \$0 (3 GB managed). **Creator:** \$9/mo annual (\$16/mo monthly, 50 GB). **Core:** \$24.50/mo annual (\$40/mo monthly, 500 GB). | Managed storage & bandwidth apply to all embeddable/unlisted videos (1 TB/mo on Free/Creator; 2 TB/mo on Core). | **4K/HDR ABR**, ad-free, auto-captions, transcripts, chapters, clean player. | **Medium–High.** Less blocked than YouTube, though some strict school filters block `vimeo.com` / `player.vimeo.com`. | Clean static `<iframe>` snippet. | Unlisted/password on Free/Creator; **domain-level embed privacy requires Core (\$24.50/mo annual)**. |

### Primary Sources for Video Comparison

- **Cloudflare Stream:** [Pricing](https://developers.cloudflare.com/stream/pricing/) (Oct 27, 2026), [FAQ](https://developers.cloudflare.com/stream/faq/) (Sep 8, 2026), [Use the Stream Player](https://developers.cloudflare.com/stream/viewing-videos/using-the-stream-player/) (Jun 19, 2026), [Secure your Stream](https://developers.cloudflare.com/stream/viewing-videos/securing-your-stream/) (Dec 3, 2026), [Add Captions](https://developers.cloudflare.com/stream/edit-videos/adding-captions/) (Oct 12, 2026).
- **Cloudflare Video Policy (R2 vs. CDN proxy):** [Delivering Videos with Cloudflare](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/) (Aug 25, 2026). Cloudflare's restriction targets serving video from external origins through the free/Pro/Business CDN proxy; serving objects stored in paid Developer Platform services (R2 or Stream) is permitted.
- **YouTube:** [Upload videos longer than 15 minutes](https://support.google.com/youtube/answer/71673), [Embed videos & playlists](https://support.google.com/youtube/answer/171780) (covers `youtube-nocookie.com`, firewall allowlisting, and HTTP `Referer` / Error 153 requirement), [Restrict embedding](https://support.google.com/youtube/answer/6301625), [Automatic captioning](https://support.google.com/youtube/answer/6373554).
- **Google Drive:** [Store & play video in Google Drive](https://support.google.com/drive/answer/2423694), [Files you can store in Google Drive](https://support.google.com/drive/answer/37603), [Google Help — Playback limit exceeded](https://support.google.com/drive/thread/314806684/number-of-allowed-playbacks-has-been-exceeded).
- **Vimeo (2026 Plan Overhaul):** [About Vimeo plans](https://help.vimeo.com/hc/en-us/articles/12425432033937-About-Vimeo-plans), [About changes to Vimeo plans in 2026](https://help.vimeo.com/hc/en-us/articles/52596250640785-About-changes-to-Vimeo-plans-in-2026), [About the Vimeo Free plan](https://help.vimeo.com/hc/en-us/articles/12425432518801-About-the-Vimeo-Free-plan), [About the Vimeo Creator plan](https://help.vimeo.com/hc/en-us/articles/49786903331985-About-the-Vimeo-Creator-plan), [About the Vimeo Core plan](https://help.vimeo.com/hc/en-us/articles/49786876885137-About-the-Vimeo-Core-plan).

---

## 5. Concrete Monthly Cost Scenarios (1-Hour HD Lessons)

Assumptions for a typical course library: **15 one-hour HD lessons** (900 minutes total; ~1.8 GB per 1080p MP4 at 4 Mbps = **~27 GB** raw storage).

| Usage Scenario | Cloudflare Stream | Cloudflare R2 Direct MP4 | Unlisted YouTube | Vimeo Creator (Annual) | Vimeo Core (Annual, Domain Lock) |
| --- | --- | --- | --- | --- | --- |
| **Light / Normal term** (60 students × 2 hrs/mo = 7,200 min) | **\$12.20/mo** (\$5 storage + \$7.20 delivery) | **\$0.26/mo** (17 billable GB × \$0.015) | **\$0/mo** | **\$9.00/mo** (within 50 GB & 1 TB bw) | **\$24.50/mo** |
| **Heavy exam revision** (60 students × 8 hrs/mo = 28,800 min) | **\$33.80/mo** (\$5 storage + \$28.80 delivery) | **\$0.26/mo** (\$0 egress) | **\$0/mo** | **\$9.00/mo** (~860 GB bw, near 1 TB cap) | **\$24.50/mo** |
| **Large library: 30 × 1-hr lessons** (1,800 min / ~54 GB, 10,000 min/mo watched) | **\$20.00/mo** (\$10 storage + \$10 delivery) | **\$0.66/mo** (44 billable GB × \$0.015) | **\$0/mo** | Exceeds 50 GB limit → must upgrade | **\$24.50/mo** |

---

## 6. Practical Architecture for `student-study-guide`

Because the study guide is a zero-build static HTML site hosted on Cloudflare Pages:

1. **Keep HTML/CSS/JS + small images/PDFs (< 25 MiB)** in Git → deployed automatically to **Cloudflare Pages** (free, unlimited bandwidth).
2. **Store all DAW templates, Logic Pro `.zip` projects, WAV stems, and large PDFs** in a **Cloudflare R2** Standard bucket exposed via a **custom domain** (e.g., `files.<domain>`), linked directly from static `<a href="..." download>` tags.
3. **For 1-hour HD teaching videos:**
   - If the teacher is willing to spend **~\$10–\$20/month** for zero-maintenance adaptive streaming, AI captions, and guaranteed school-firewall compatibility, use **Cloudflare Stream** (`<iframe>` embed + `allowedOrigins` domain lock).
   - If the budget must stay **near \$0** and the school network **does not block YouTube**, use **Unlisted YouTube** (`youtube-nocookie.com/embed/...`) — verifying the channel via phone so uploads > 15 min are enabled, and ensuring the site does not strip the `Referer` header.
   - If the budget must stay **< \$1/month** and the school network **blocks YouTube**, serve compressed 720p/1080p `faststart` H.264 MP4s (2.5–4 Mbps) directly from the **R2 custom domain** via native HTML5 `<video controls preload="metadata">` with `.vtt` caption tracks.
