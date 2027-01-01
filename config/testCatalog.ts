/**
 * Links requirements to the tests that check them. This is what makes coverage
 * a calculation rather than an opinion.
 *
 * `automated` lists the IDs that test titles start with. The QA report fails if an
 * ID here has no matching test, or if a test has an ID that is missing here.
 */
export type Risk = 'high' | 'medium' | 'low';

export interface ManualCase {
  id: string;
  title: string;
  /** Why a person does this rather than a script. */
  reason: string;
  /** Update this by hand when somebody performs the check. */
  result: 'not run' | 'passed' | 'failed';
}

export interface Requirement {
  id: string;
  title: string;
  risk: Risk;
  automated: string[];
  manual?: ManualCase[];
}

export const requirements: Requirement[] = [
  {
    id: 'REQ-01',
    title: 'People can sign in with valid credentials only',
    risk: 'high',
    automated: [
      'AUTH-UI-01',
      'AUTH-UI-02',
      'AUTH-UI-03',
      'AUTH-UI-04',
      'AUTH-UI-07',
      'AUTH-API-01',
      'AUTH-API-02',
      'AUTH-API-03',
      'NEG-09',
    ],
  },
  {
    id: 'REQ-02',
    title: 'Sessions end on logout, deletion and deactivation',
    risk: 'high',
    automated: ['AUTH-UI-05', 'AUTH-API-04', 'FLOW-01', 'FLOW-03'],
  },
  {
    id: 'REQ-03',
    title: 'Sessions expire after one hour',
    risk: 'medium',
    automated: [],
    manual: [
      {
        id: 'MAN-01',
        title: 'Leave a session idle for over an hour, then try to use it',
        reason: 'The app has no way to move its clock, and a one-hour test is not worth running.',
        result: 'not run',
      },
    ],
  },
  {
    id: 'REQ-04',
    title: 'People can register for a standard account',
    risk: 'high',
    automated: ['AUTH-UI-08', 'AUTH-UI-09', 'AUTH-API-05', 'NEG-03'],
  },
  {
    id: 'REQ-05',
    title: 'Signed-in users can list, search and filter users',
    risk: 'medium',
    automated: [
      'USER-UI-01',
      'USER-UI-02',
      'USER-UI-03',
      'USER-UI-04',
      'USER-API-01',
      'USER-API-02',
      'USER-API-03',
    ],
  },
  {
    id: 'REQ-06',
    title: 'Users can view profiles and update their own',
    risk: 'medium',
    automated: ['USER-UI-10', 'USER-UI-11', 'USER-API-04', 'NEG-04'],
  },
  {
    id: 'REQ-07',
    title: 'Administrators can create, edit and delete users',
    risk: 'high',
    automated: [
      'USER-UI-05',
      'USER-UI-06',
      'USER-UI-07',
      'USER-API-05',
      'USER-API-06',
      'USER-API-07',
      'NEG-05',
      'NEG-10',
    ],
  },
  {
    id: 'REQ-08',
    title: 'Invalid data is rejected with a useful message',
    risk: 'medium',
    automated: ['USER-UI-08', 'USER-UI-09', 'NEG-01', 'NEG-02', 'NEG-06', 'NEG-07', 'NEG-08'],
  },
  {
    id: 'REQ-09',
    title: 'Roles limit what each person can see and do',
    risk: 'high',
    automated: [
      'AUTH-UI-06',
      'RBAC-UI-01',
      'RBAC-UI-03',
      'RBAC-UI-04',
      'RBAC-API-02',
      'RBAC-API-03',
      'RBAC-API-04',
      'RBAC-API-05',
      'FLOW-02',
    ],
  },
  {
    id: 'REQ-10',
    title: 'Administrators can review account totals and an audit log',
    risk: 'medium',
    automated: ['RBAC-UI-02', 'RBAC-API-01'],
  },
  {
    id: 'REQ-11',
    title: 'The app can be used with a keyboard and a screen reader',
    risk: 'medium',
    automated: [],
    manual: [
      {
        id: 'MAN-02',
        title: 'Complete login, create user and delete user using only a keyboard',
        reason: 'Whether focus order makes sense is a human judgment.',
        result: 'not run',
      },
      {
        id: 'MAN-03',
        title: 'Repeat MAN-02 with a screen reader and note anything confusing',
        reason: 'A script can check that labels exist, not that they help.',
        result: 'not run',
      },
    ],
  },
  {
    id: 'REQ-12',
    title: 'The layout stays usable on a phone-sized screen',
    risk: 'low',
    automated: [],
    manual: [
      {
        id: 'MAN-04',
        title: 'Review every page at phone width',
        reason: 'The design is small and changes rarely, so visual baselines would cost more.',
        result: 'not run',
      },
    ],
  },
  {
    id: 'REQ-13',
    title: 'Repeated failed logins are slowed down or blocked',
    risk: 'high',
    // Known gap: the demo app does not implement this, so there is nothing to test yet.
    automated: [],
  },
];
