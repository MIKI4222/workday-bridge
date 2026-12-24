# Workday Bridge

Plan handovers and maintenance dates across England and Wales, Scotland, and Northern Ireland. The project combines a shared-date planner, a batch audit, a calendar management and transaction page, and a guide. Date outcomes come from the Bank Day Quorum Intelligent Contract.

## Try it

1. In **Planner**, start on `2026-12-28` with England and Wales and Scotland selected. The weekday-only result is December 28. The finalized contract returns December 29 and lists Boxing Day in both regions.
2. Change the date to `2026-01-02`. England and Wales alone returns January 2. Including Scotland returns January 5 and shows the holiday and the weekend.
3. Run **Batch review** to check up to twenty proposed starts and export the requested inputs, outcomes, and calendar revisions as JSON.
4. In **Calendars**, look up 2026 and check the finalized example receipt. To request a refresh, choose a year and browser wallet, review the fee and sign. Return to Planner after successful finalization. Pending hashes saved by this browser are tracked on subsequent page visits.

## Contract integration

The app uses GenLayerJS on Studio Dev, chain `61997`, to read `next_common_day` and `calendar_revision` from finalized state. Wallets sign `refresh_year(year, expected_revision)` in Full Consensus. Each validator independently fetches the official GOV.UK feed and reconstructs the regional date and holiday map. The write requires exact agreement and updates the revision. The search stops at the first weekday with missing calendar evidence. Reads work without connecting a wallet. The app's weekday baseline is computed locally.

The app covers published bank holidays and weekends. Check team opening hours and statutory deadlines separately. [GOV.UK calendar](https://www.gov.uk/bank-holidays)

The deployed contract source is in [contracts](contracts/bank_day_quorum.py). [Contract deployment](https://explorer-studio-next.genlayer.com/address/0x4Caf38D05263eDf321dbE3677219de8500Bc777E) · [Successful refresh](https://explorer-studio-next.genlayer.com/tx/0x2d9958682b515a57084f0cc0a01642a936ca4ce8df9b715a1dd8ee3f2f323091)

## Build and verify

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm run build
npm run smoke
```

The smoke script reads the current finalized calendar and the existing receipt. It does not send a transaction. Import the repository into Vercel with the Vite preset and `dist` output directory. The included rewrites support direct visits to the application pages. No environment variables are required.
