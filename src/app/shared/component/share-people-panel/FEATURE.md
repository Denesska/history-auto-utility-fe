# Share people panel (`<app-share-people-panel>`)

## Functionality

The one "share with another person" screen of the app, used by car sharing and trip sharing. From top to bottom: a line saying what is being shared; an "Invite user" block (search by name or email, or type a full address; optional role picker; "Send invite"); the "People with access" list (avatar, name, email; the owner/creator carries a badge, everybody else a trash button, and a role picker when roles are used); pending invitations as dashed cards with a "Cancel" button; for a person who was only given access, a "Leave" button; and, for cars, a "What can each role do?" explainer. Someone who may not manage sharing sees the list (and "Leave") but no invite form or remove buttons.

## Implementation

- `share-people-panel.component.*` (selector `app-share-people-panel`, host class `hau-page-panel`, root `<ion-content class="svp-page">`; classes keep the old `svp-*` prefix). Owns only presentation and the recipient search (`ShareUserSearchService`, `GET car/access/user-search`, debounce 300 ms, min 3 chars, `<app-autocomplete [remote]>`); owns no data.
- Inputs: `subtitle` (translated), `people: SharePerson[]` (`{ id, user, role?, isOwner, pending }`), `loading`, `canManage` (default true), `roles: DropdownOption[] | null` (null = no roles: no role pickers), `defaultRole`, `roleExplainer: ShareRolesExplainer | null`, `ownerLabel`, `canLeave` + `leaveLabel`, `inviting`, `error`.
- Outputs: `invite({ email, role | null })`, `roleChange({ person, role })`, `remove(person)` (also used for cancelling a pending invite), `leave`.
- The host drives `inviting` / `error`; when `inviting` goes true to false without an `error` the recipient field is cleared.
- Hosts: `features/cars/car-sharing/share-vehicle-panel.component.ts` (NGXS `CarAccessFacade`, roles FULL/USER/MAINTENANCE/VIEWER) and `features/trips/trip-sharing/trip-sharing-page.component.ts` (`TripsService`, no roles).
- i18n: `shared.sharePeople.*` (generic labels); hosts supply their own subtitle, owner label, role labels and explainer.
