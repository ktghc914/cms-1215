# Changelog

## [0.2.0.0] - 2026-12-17

### Added
- **Save a course as a PDF flyer.** The course detail page has a new 存成 PDF button that downloads a one-page A4 flyer: title, vendor, hours, price, credit points, course content, certifications, and a QR code that opens the public course page.
- Chinese text prints correctly on every browser, because the flyer is built from the course data with a bundled Noto Sans TC font rather than a screenshot of the page.
- If the export fails, a message names the problem with a short error code, and the button can simply be clicked again. Internal fields (remarks, other info, publish status, audit info) never appear on the flyer.
