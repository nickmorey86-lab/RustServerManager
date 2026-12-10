# Design principles

## Buttons

- Each page should have a single primary action button.
- Primary function button should be btn-primary.
- All other buttons on page should be btn-secondary.
- Desctuctive buttons should be btn-del.
- All buttons should use the standard RSM gloss styling.
- Button styling should remain consistent across all pages.
- Main function button should not be disabled so that warnings can be displayed
- Secondary submission buttons should be disabled until data is entered.

## CSS

- Common classes should be reused wherever possible.
- Shared layouts should use standard container classes.
- New pages should follow established styling patterns before introducing new classes.
- CSS should be reviewed periodically and consolidated where duplicate styles exist.
- See template.css for basic classes, use as required

## Containers

- Pages should use a consistent structure:
- Section
- Section Header
- Section Body
- Section Footer
- Fields, inline layouts, and grids should be used within sections as required.
- Similar functionality should use the same layout structure throughout the application.

## Inputs and fields

- Textboxes should be used for free-form user input
- Checkboxes should be used for boolean or enable/disable functionality.
- Dropdowns should be used for predefined selections.
- Browse buttons should be paired with file-path fields where file selection is required.
- Labels should always be displayed for user-editable fields.
- Help text should be provided where functionality may not be immediately obvious.

## Validation

- Validation should only apply to fields required for the selected feature.
- Disabled features should not trigger validation errors.
- Enabling a feature should require completion of any dependant settings.
- Validation should occur before saving settings.
- Validation messages should clearly identify missing or invalid fields.
- Users should always be informed why a save operation failed.

## Notifications

- All save errors should use ModalError.
- A standard ModalSuccess should be used for successful save operations.
- Notifications should be consistent throughout the application.
- Validation failures should provide clear explanations of missing requirements.
- Complex validation feedback may use inline warning panels where appropriate.
  
## Settings Persistence

- Settings pages must support both save and load operations.
- Settings must persist between application restarts.
- Default values should be provided where appropriate.
- Save and load structures should reflect the UI structure where practical.
- Settings should be stored using the most appropriate storage mechanism for the feature.
  
## Feature Availability

- Features under active development may be marked as "Coming Soon".
- Incomplete features should not block unrelated settings from saving.
- Disabled or unavailable functionality should communicate its status clearly to the user.
- Future functionality may remain in the codebase if it supports a planned feature.

## General page styling

- Every colour should be linked to a variable stored in theme types
- styling should be consistent on all pages
  