# Artifact 版(claude.ai の中で動くページ)

| ファイル | 公開先 | 内容 |
|---|---|---|
| `ai-sales-internal.html` | https://claude.ai/artifact/7ufffk29Qo61KSRAvDc6Kg | AI営業マン 社内版。各自の Claude アカウントで動き、Google ドライブの資料を探して答える |

## 社内版の仕組み
- **AI:** 使う人自身の Claude アカウント(`sample` 機能)。API キーは不要。
- **資料:** 使う人の Google ドライブ コネクタで検索・読み込み。管理者が営業資料フォルダの ID を設定すると、検索範囲をそのフォルダに絞れる。
- **障害一覧(システム部アプリとの連携):** システム部のトラブル管理表を Google スプレッドシート コネクタで読み取り専用で参照。シートの場所は共有データ `config/settings` の `troubleSheetId` / `troubleRange`。列は見出しの名前で読むため、列の並び替えには影響されない。見出しの名前が変わったらページの `INC_FIELDS` を合わせる。他施設の名前はお客様向け文面に出さないよう AI に指示している。
- **社内 Slack:** 使う人の Slack コネクタで公開チャンネルだけを検索(`slack_search_public`)。結果は `redact()` で電話番号・メール・リンク・顧客番号を伏せ字にしてから AI に渡す。Slack の内容はお客様向け文面に入れないよう AI に指示している。
- **価格:** ページの共有データ `config/price-master` に価格表を保存。閲覧者は読み取りのみ、変更は編集者だけ。
- **見積もり計算:** ページ内の `calcQuote` は `src/lib/pricing/calculate.ts` と同じ規則。どちらかを変えたら、もう一方も合わせて変えること。
- **価格表の元データ:** `src/lib/pricing/price-master.json`。変更したら共有データにも反映する。
