# Accessibility review

Automated checks run axe-core through Playwright on home, new application, new
application with a form error, and application detail. Serious and critical
violations fail the test. Failures report the page, axe rule, and affected
element selector. There are currently no reviewed exceptions.

Manual keyboard checklist:

- [ ] Tab order follows the visual reading order on home, new application, and detail.
- [ ] Every focused link, field, select, and button has a visible focus indicator.
- [ ] Every form control has a visible, programmatic label.
- [ ] Form errors are announced and associated with the relevant field.
- [ ] Status text and status updates are understandable without relying on color.

The Playwright check temporarily removes the test control's accessible name,
asserts that axe reports the `label` rule, restores the name, and completes the
keyboard flow. The test uses only a fake application and local server data.
