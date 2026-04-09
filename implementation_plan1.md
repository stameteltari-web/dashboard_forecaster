# Preview Unification Implementation Plan

Unify the "Preview" button functionality on the Dashboard with the visual preview modals used in the Harian and Mingguan forms.

## User Review Required

> [!IMPORTANT]
> The "Preview" button on the Dashboard will now open an interactive modal (with a "Download Image" option) instead of immediately opening a PDF in a new tab. The "Cetak PDF" button will remain as is for direct PDF generation.

## Proposed Changes

### [client/src/utils/wilayahHelpers.js](file:///c:/Users/Dell/Documents/testingclasp/client/src/utils/wilayahHelpers.js)
- [NEW] Add `parseRecalledWeeklyData` helper to unify weekly data parsing logic between the form and dashboard.

### [client/src/pages/DashboardPage.jsx](file:///c:/Users/Dell/Documents/testingclasp/client/src/pages/DashboardPage.jsx)
- [MODIFY] Import `PreviewHarianModal`, `PreviewMingguanModal`, and parsing helpers.
- [MODIFY] Add state for Harian and Mingguan preview modals.
- [NEW] Implement `handlePreview` function to fetch full data and trigger the appropriate modal.
- [MODIFY] Update UI buttons to use `handlePreview` for the "Eye" icon buttons.

### [client/src/pages/MingguanPage.jsx](file:///c:/Users/Dell/Documents/testingclasp/client/src/pages/MingguanPage.jsx)
- [MODIFY] (Optional) Refactor to use the new `parseRecalledWeeklyData` helper from `wilayahHelpers.js` for consistency.

## Verification Plan

### Manual Verification
1.  Navigate to the Dashboard.
2.  Click the "Preview" (Eye icon) on a Harian record.
    -   Verify it shows the `PreviewHarianModal` with correct data.
    -   Verify the "Download" button inside the modal works.
3.  Click the "Preview" (Eye icon) on a Mingguan record.
    -   Verify it shows the `PreviewMingguanModal` with correct data.
4.  Click the "Cetak PDF" (PDF icon) on any record.
    -   Verify it still opens the PDF in a new tab as before.
