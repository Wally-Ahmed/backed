# Spend ledger (Backed demo video)

One row per paid API call. Costs are ESTIMATES (OpenAI ~$0.015 per audio minute plus $0.60/1M input tokens; ElevenLabs rough per-character estimate). Cache hits cost nothing.

**Running total (estimated): $0.2801 over 231 rows (cache hits logged at $0)**

**ElevenLabs credits used: 1806 (stop at 11000, hard budget 12,000)**

| time | provider | model | voice | beat | chars | est. USD | cache | note |
|---|---|---|---|---|---|---|---|---|
| 2026-12-13 04:46:17 | openai | gpt-4o-mini-tts | verse | b07 | 178 | 0.0037 | miss |
| 2026-12-13 04:46:17 | openai | gpt-4o-mini-tts | cedar | b07 | 178 | 0.0031 | miss |
| 2026-12-13 04:46:18 | openai | gpt-4o-mini-tts | ash | b07 | 178 | 0.0038 | miss |
| 2026-12-13 04:47:44 | openai | gpt-4o-mini-tts | cedar | b05 | 134 | 0.0023 | miss |
| 2026-12-13 04:47:45 | openai | gpt-4o-mini-tts | cedar | b03 | 163 | 0.0023 | miss |
| 2026-12-13 04:47:45 | openai | gpt-4o-mini-tts | cedar | b01 | 196 | 0.0029 | miss |
| 2026-12-13 04:47:45 | openai | gpt-4o-mini-tts | cedar | b04 | 187 | 0.0030 | miss |
| 2026-12-13 04:47:45 | openai | gpt-4o-mini-tts | cedar | b02 | 189 | 0.0029 | miss |
| 2026-12-13 04:47:49 | openai | gpt-4o-mini-tts | cedar | b09 | 111 | 0.0017 | miss |
| 2026-12-13 04:47:49 | openai | gpt-4o-mini-tts | cedar | b06 | 149 | 0.0025 | miss |
| 2026-12-13 04:47:50 | openai | gpt-4o-mini-tts | cedar | b10 | 133 | 0.0022 | miss |
| 2026-12-13 04:47:50 | openai | gpt-4o-mini-tts | cedar | b07 | 178 | 0.0031 | miss |
| 2026-12-13 04:47:52 | openai | gpt-4o-mini-tts | cedar | b08 | 179 | 0.0034 | miss |
| 2026-12-13 04:47:54 | openai | gpt-4o-mini-tts | cedar | b11 | 135 | 0.0022 | miss |
| 2026-12-13 04:47:56 | openai | gpt-4o-mini-tts | cedar | b13 | 180 | 0.0027 | miss |
| 2026-12-13 04:47:56 | openai | gpt-4o-mini-tts | cedar | b12 | 219 | 0.0035 | miss |
| 2026-12-13 04:47:58 | openai | gpt-4o-mini-tts | cedar | b14 | 311 | 0.0052 | miss |
| 2026-12-13 04:48:10 | openai | gpt-audio-1.5 | - | rate:openai-cedar-b07,openai-verse-b07,openai-ash-b07 | 0 | 0.0149 | miss |
| 2026-12-13 04:51:23 | openai | gpt-4o-mini-tts | ash | b05 | 134 | 0.0026 | miss |
| 2026-12-13 04:51:29 | openai | gpt-4o-mini-tts | ash | b01 | 196 | 0.0034 | miss |
| 2026-12-13 04:51:29 | openai | gpt-4o-mini-tts | ash | b06 | 149 | 0.0026 | miss |
| 2026-12-13 04:51:30 | openai | gpt-4o-mini-tts | ash | b03 | 163 | 0.0033 | miss |
| 2026-12-13 04:51:31 | openai | gpt-4o-mini-tts | ash | b04 | 187 | 0.0039 | miss |
| 2026-12-13 04:51:31 | openai | gpt-4o-mini-tts | ash | b02 | 189 | 0.0042 | miss |
| 2026-12-13 04:51:35 | openai | gpt-4o-mini-tts | ash | b09 | 111 | 0.0023 | miss |
| 2026-12-13 04:51:37 | openai | gpt-4o-mini-tts | ash | b10 | 133 | 0.0028 | miss |
| 2026-12-13 04:51:37 | openai | gpt-4o-mini-tts | ash | b07 | 178 | 0.0040 | miss |
| 2026-12-13 04:51:39 | openai | gpt-4o-mini-tts | ash | b11 | 135 | 0.0026 | miss |
| 2026-12-13 04:51:41 | openai | gpt-4o-mini-tts | ash | b08 | 179 | 0.0043 | miss |
| 2026-12-13 04:51:43 | openai | gpt-4o-mini-tts | ash | b12 | 219 | 0.0045 | miss |
| 2026-12-13 04:51:48 | openai | gpt-4o-mini-tts | ash | b13 | 180 | 0.0037 | miss |
| 2026-12-13 04:51:54 | openai | gpt-4o-mini-tts | ash | b14 | 311 | 0.0063 | miss |
| 2026-12-13 04:55:01 | openai | gpt-4o-mini-tts | ash | b03 | 163 | 0.0000 | hit |  |
| 2026-12-13 04:55:01 | openai | gpt-4o-mini-tts | ash | b04 | 187 | 0.0000 | hit |  |
| 2026-12-13 04:55:01 | openai | gpt-4o-mini-tts | ash | b01 | 196 | 0.0000 | hit |  |
| 2026-12-13 04:55:01 | openai | gpt-4o-mini-tts | ash | b02 | 189 | 0.0000 | hit |  |
| 2026-12-13 04:55:01 | openai | gpt-4o-mini-tts | ash | b05 | 134 | 0.0000 | hit |  |
| 2026-12-13 04:55:03 | openai | gpt-4o-mini-tts | ash | b06 | 149 | 0.0000 | hit |  |
| 2026-12-13 04:55:06 | openai | gpt-4o-mini-tts | ash | b07 | 178 | 0.0000 | hit |  |
| 2026-12-13 04:55:07 | openai | gpt-4o-mini-tts | ash | b08 | 179 | 0.0000 | hit |  |
| 2026-12-13 04:55:07 | openai | gpt-4o-mini-tts | ash | b09 | 111 | 0.0000 | hit |  |
| 2026-12-13 04:55:08 | openai | gpt-4o-mini-tts | ash | b10 | 133 | 0.0000 | hit |  |
| 2026-12-13 04:55:08 | openai | gpt-4o-mini-tts | ash | b11 | 135 | 0.0000 | hit |  |
| 2026-12-13 04:55:08 | openai | gpt-4o-mini-tts | ash | b12 | 219 | 0.0000 | hit |  |
| 2026-12-13 04:55:08 | openai | gpt-4o-mini-tts | ash | b13 | 180 | 0.0000 | hit |  |
| 2026-12-13 04:55:09 | openai | gpt-4o-mini-tts | ash | b14 | 311 | 0.0000 | hit |  |
| 2026-12-13 04:55:37 | elevenlabs | eleven_v4 | ynUcJpglne1SRSNHFg1k | probe | 28 | 0.0005 | miss | credits=6.0 (header) |
| 2026-12-13 04:55:59 | elevenlabs | eleven_v4 | Z2fsAwk7IblvPhYzfslC | probe | 28 | 0.0005 | miss | credits=6.0 (header) |
| 2026-12-13 04:56:46 | elevenlabs | eleven_v4 | O25OBJSCm417f6WHn13t | b07 | 178 | 0.0031 | miss | credits=39.0 (header) |
| 2026-12-13 04:56:49 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 178 | 0.0031 | miss | credits=39.0 (header) |
| 2026-12-13 04:56:54 | elevenlabs | eleven_v4 | kQWyq6XfiOkDFCzENZHW | b07 | 178 | 0.0031 | miss | credits=39.0 (header) |
| 2026-12-13 04:57:27 | openai | gpt-audio-1.5 | - | rate:elevenlabs-sEvGe9OwdHzYMnAxOHZM-b07,elevenlabs-kQWyq6XfiOkDFCzENZHW-b07,elevenlabs-O25OBJSCm417f6WHn13t-b07,openai-ash-b07 | 0 | 0.0200 | miss |  |
| 2026-12-13 04:58:24 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 196 | 0.0034 | miss | credits=43.0 (header) |
| 2026-12-13 04:58:36 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 189 | 0.0034 | miss | credits=42.0 (header) |
| 2026-12-13 04:58:48 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 196 | 0.0000 | hit |  |
| 2026-12-13 04:58:48 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 189 | 0.0000 | hit |  |
| 2026-12-13 04:59:02 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 163 | 0.0029 | miss | credits=36.0 (header) |
| 2026-12-13 04:59:10 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 187 | 0.0033 | miss | credits=41.0 (header) |
| 2026-12-13 04:59:15 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 134 | 0.0023 | miss | credits=29.0 (header) |
| 2026-12-13 04:59:20 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 149 | 0.0026 | miss | credits=33.0 (header) |
| 2026-12-13 04:59:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 178 | 0.0031 | miss | credits=39.0 (header) |
| 2026-12-13 04:59:45 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 179 | 0.0031 | miss | credits=39.0 (header) |
| 2026-12-13 04:59:51 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 111 | 0.0019 | miss | credits=24.0 (header) |
| 2026-12-13 04:59:56 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 133 | 0.0023 | miss | credits=29.0 (header) |
| 2026-12-13 05:00:01 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 135 | 0.0024 | miss | credits=30.0 (header) |
| 2026-12-13 05:00:11 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 219 | 0.0038 | miss | credits=48.0 (header) |
| 2026-12-13 05:00:18 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 180 | 0.0032 | miss | credits=40.0 (header) |
| 2026-12-13 05:00:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 311 | 0.0054 | miss | credits=68.0 (header) |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b01 | 196 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b02 | 189 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b03 | 163 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b05 | 134 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b04 | 187 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b08 | 179 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b07 | 178 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b06 | 149 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b10 | 133 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b09 | 111 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b11 | 135 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b12 | 219 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b13 | 180 | 0.0000 | hit |  |
| 2026-12-13 05:04:30 | openai | gpt-4o-mini-tts | ash | b14 | 311 | 0.0000 | hit |  |
| 2026-12-13 05:07:10 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 196 | 0.0034 | miss | credits=43.0 (header) |
| 2026-12-13 05:07:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 196 | 0.0034 | miss | credits=43.0 (header) |
| 2026-12-13 05:07:38 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 196 | 0.0034 | miss | credits=43.0 (header) |
| 2026-12-13 05:39:16 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 118 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:39:20 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:39:24 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 117 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:39:28 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 130 | 0.0023 | miss | credits=29.0 (header) |
| 2026-12-13 05:39:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:39:36 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 165 | 0.0029 | miss | credits=36.0 (header) |
| 2026-12-13 05:39:40 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0025 | miss | credits=31.0 (header) |
| 2026-12-13 05:39:44 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0017 | miss | credits=21.0 (header) |
| 2026-12-13 05:39:49 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 173 | 0.0030 | miss | credits=38.0 (header) |
| 2026-12-13 05:39:53 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0025 | miss | credits=31.0 (header) |
| 2026-12-13 05:39:58 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 130 | 0.0023 | miss | credits=29.0 (header) |
| 2026-12-13 05:40:01 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 78 | 0.0014 | miss | credits=17.0 (header) |
| 2026-12-13 05:40:06 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 112 | 0.0020 | miss | credits=25.0 (header) |
| 2026-12-13 05:40:11 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 145 | 0.0026 | miss | credits=32.0 (header) |
| 2026-12-13 05:40:16 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0027 | miss | credits=34.0 (header) |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 118 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 117 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 130 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 165 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 05:40:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0028 | miss | credits=35.0 (header) |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 130 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 78 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 112 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 145 | 0.0000 | hit |  |
| 2026-12-13 05:40:32 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 118 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 117 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 130 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 165 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 05:41:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 05:41:25 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0027 | miss | credits=34.0 (header) |
| 2026-12-13 05:41:28 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0015 | miss | credits=19.0 (header) |
| 2026-12-13 05:41:31 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0020 | miss | credits=25.0 (header) |
| 2026-12-13 05:41:31 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 145 | 0.0000 | hit |  |
| 2026-12-13 05:41:31 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0000 | hit |  |
| 2026-12-13 05:42:57 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:43:03 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0021 | miss | credits=26.0 (header) |
| 2026-12-13 05:43:13 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 118 | 0.0000 | hit |  |
| 2026-12-13 05:43:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0000 | hit |  |
| 2026-12-13 05:43:15 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 117 | 0.0000 | hit |  |
| 2026-12-13 05:43:15 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 130 | 0.0000 | hit |  |
| 2026-12-13 05:43:17 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 05:43:18 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 165 | 0.0000 | hit |  |
| 2026-12-13 05:43:19 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 05:43:21 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 05:43:22 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 05:43:24 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 05:43:25 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 05:43:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 05:43:28 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 05:43:29 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 145 | 0.0000 | hit |  |
| 2026-12-13 05:43:30 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 148 | 0.0026 | miss | credits=33.0 (header) |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 120 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 117 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 130 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 165 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 145 | 0.0000 | hit |  |
| 2026-12-13 05:50:14 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0000 | hit |  |
| 2026-12-13 06:54:47 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b00 | 51 | 0.0009 | miss | credits=11.0 (header) |
| 2026-12-13 06:54:53 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02b | 136 | 0.0024 | miss | credits=30.0 (header) |
| 2026-12-13 06:54:58 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 152 | 0.0026 | miss | credits=33.0 (header) |
| 2026-12-13 06:55:02 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 128 | 0.0022 | miss | credits=28.0 (header) |
| 2026-12-13 06:55:06 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 141 | 0.0025 | miss | credits=31.0 (header) |
| 2026-12-13 06:55:10 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 113 | 0.0020 | miss | credits=25.0 (header) |
| 2026-12-13 06:55:10 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 06:55:17 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 159 | 0.0028 | miss | credits=35.0 (header) |
| 2026-12-13 06:55:17 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 06:55:18 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 06:55:20 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 06:55:22 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 06:55:24 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 06:55:26 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 06:55:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 06:55:34 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 159 | 0.0028 | miss | credits=35.0 (header) |
| 2026-12-13 06:55:34 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 155 | 0.0000 | hit |  |
| 2026-12-13 06:56:04 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 141 | 0.0025 | miss | credits=31.0 (header) |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b00 | 51 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02b | 136 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 152 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 128 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 141 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 113 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 159 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 06:56:27 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 06:56:34 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 157 | 0.0028 | miss | credits=35.0 (header) |
| 2026-12-13 06:56:35 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 32 | 0.0006 | miss | credits=7.0 (header) |
| 2026-12-13 06:57:35 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b00 | 51 | 0.0000 | hit |  |
| 2026-12-13 06:57:35 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 128 | 0.0000 | hit |  |
| 2026-12-13 06:57:35 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02b | 136 | 0.0000 | hit |  |
| 2026-12-13 06:57:41 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 152 | 0.0026 | miss | credits=33.0 (header) |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b01 | 152 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 113 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 159 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 157 | 0.0000 | hit |  |
| 2026-12-13 06:57:42 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 32 | 0.0000 | hit |  |
| 2026-12-13 07:01:03 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b00 | 51 | 0.0000 | hit |  |
| 2026-12-13 07:01:03 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02b | 136 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02c | 218 | 0.0038 | miss | credits=48.0 (header) |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b02 | 128 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b03 | 152 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b04 | 113 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b05 | 119 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b06 | 159 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b07 | 142 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b08 | 94 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b09 | 159 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b10 | 139 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b11 | 156 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b12 | 85 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b13 | 115 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b14 | 157 | 0.0000 | hit |  |
| 2026-12-13 07:01:09 | elevenlabs | eleven_v4 | sEvGe9OwdHzYMnAxOHZM | b15 | 32 | 0.0000 | hit |  |
