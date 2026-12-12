# CSS & UI Standardisation Audit

## High Priority - Design System

### Buttons

- Create standard button hierarchy
- btn-primary = main page action
- btn-secondary = supporting actions
- btn-del = destructive actions
- Ensure all buttons use consistent gloss styling
- Ensure all pages use the correct button type
- Audit application for buttons using incorrect colour classes
  
### Notifications

- Create ModalSuccess
- Route all successful save notifications through ModalSuccess
- Route all save errors through ModalError
- Standardise notification handling across all settings pages
  
### Containers

- Verify standard layout pattern:
- Section
- Section Header
- Section Body
- Section Footer
- Audit all pages for consistency
  
## Global CSS Refactor

## CSS Architecture

### Global Styles

- Create global CSS files
- Move reusable styles into global CSS
- Leave page-specific styles in local CSS files
  
### Standard Class Inventory

- Identify all repeated layout classes
- Identify all repeated form/input classes
- Identify all repeated button classes
- Identify all repeated container classes
  
### CSS Template

- Create base template CSS file
- Define minimum classes every page should support
- Update DesignPrinciples.md once template is finalised
  
## Theme System Improvements

## Button Gloss

### Investigation

- Move button gloss from hardcoded CSS into theme variables
- Replace:
CSS
background: linear-gradient(...)

with:

CSS
var(--button-gloss)

### Theme Builder

- Add button gloss support to Theme Builder
- Add gloss enable/disable option
- Determine if gloss should be:
 Single gloss variable
 Light gloss
 Medium gloss
 Dark gloss

### Design Decision Required

- Decide whether different button types need different gloss intensities
 Primary
 Secondary
 Delete

## Theme Variables Audit

### Missing Theme Variables

- Review button hover colour
- Ensure hover colour uses theme variable
- Remove hardcoded hover colours
  
### Sidebar Colours

- Verify sidebar hover colour is theme controlled
- Verify sidebar active colour is theme controlled
  
### Navigation

- Review settings tab transition animation
- Investigate why transition appears vertical rather than horizontal
  
## Theme Builder Review

## Theme Builder Feature Audit

### Button Styling

- Confirm primary button colours display correctly
- Confirm secondary button colours display correctly
- Confirm delete button colours display correctly
  
### Theme Card Review

- Fix Theme Card button colour usage
- Add primary button preview
- Add secondary button preview
- Verify delete button preview
  
### Theme Preview Accuracy

- Audit Theme Card against actual application appearance
- Ensure Theme Card accurately reflects live theme
  
## CSS Cleanup

## Naming Standards

### AntiChat Spam Rules

- Review use of "modal" terminology
- Determine whether popup is actually a modal
- Decide whether popup should become reusable component
- Delay CSS cleanup until architecture decision made
  
### Chat Rules

- Review CSS class naming
- Rename inconsistent class names
- Align naming with global standards
  
### Layout Class Review

- Section Header / Section Title
- Investigation

- Current:

### CSS

.section-header
.section-title
 Define intended purpose of each class
 Determine if one should become:
 Main heading
 Subtitle
 Standardise usage across application
AntiCheat vs ThemeBuilder
 Compare current implementations
 Decide canonical approach
 Refactor secondary implementation
Input Container Audit

Current:

apiset-box
 Compare against other input wrappers
 Determine if duplicate functionality exists elsewhere
 Consolidate into standard reusable class if appropriate
Application-Wide Review
CSS Consolidation Pass

### Once standards are complete

 API Services
 Server Messages
 AntiCheat
 OtherStuff
 Admin/Whitelist
 Language Filter
 Chat Rules
 AntiChat Spam Rules
 Theme Builder
 Theme Cards
 Dashboard
 Server Manager pages

### Review each page against

 DesignPrinciples.md
 Global CSS template
 Standard button system
 Standard notification system
 Standard container layout

### Future / Parked

### Map Server

 Revisit when feature development resumes
 Restore Browse API integration
 Restore Map Server configuration UI
 Integrate with current design standards

## Modal Audit List

### Modals

- Review ModalError
- Review ModalSave
- Create shared modal structure
- Move inline styling to CSS
- Create modals.css
- Convert all modals to use shared classes
- Standardise modal button styling
- Ensure modals follow DesignPrinciples.md
