export type ErrorActionKey =
  | 'homepage'
  | 'go-back'
  | 'login-again'
  | 'contact-support'
  | 'try-again'
  | 'refresh-page'
  | 'visit-help-center'
  | 'return-dashboard'
  | 'verify-email'
  | 'admin-overview'
  | 'admin-directory'
  | 'members-directory';

export type ErrorIconKind =
  | 'shield-alert'
  | 'lock'
  | 'search-x'
  | 'ban'
  | 'clock'
  | 'git-compare'
  | 'trash'
  | 'file-warning'
  | 'file-x'
  | 'alert-triangle'
  | 'gauge'
  | 'server-crash'
  | 'wrench'
  | 'wifi-off'
  | 'mail-check'
  | 'inbox'
  | 'user-x'
  | 'map-pin-off';

export interface ErrorDescriptor {
  key: string;
  httpStatus: number | null;
  codeLabel: string;
  badge: string;
  title: string;
  description: string;
  instructions: string[];
  icon: ErrorIconKind;
  tone: 'navy' | 'gold' | 'red' | 'amber';
  actions: ErrorActionKey[];
  isAdmin?: boolean;
}

export const HTTP_ERROR_CODES_LIST = [
  400, 401, 403, 404, 405, 408, 409, 410, 413, 415, 422, 429, 500, 502, 503, 504,
] as const;

export const ERROR_CATALOG: Record<string, ErrorDescriptor> = {
  // =========================================================================
  // 1. ALL 16 HTTP ERROR PAGES
  // =========================================================================
  '400': {
    key: '400',
    httpStatus: 400,
    codeLabel: '400',
    badge: '400 • Bad Request',
    title: 'Bad Request',
    description:
      'The server could not understand your request due to invalid parameters or malformed input.',
    instructions: [
      'Check that all required fields and URL parameters are properly formatted.',
      'Return to the previous page and submit the form again.',
    ],
    icon: 'alert-triangle',
    tone: 'amber',
    actions: ['go-back', 'homepage', 'contact-support'],
  },
  '401': {
    key: '401',
    httpStatus: 401,
    codeLabel: '401',
    badge: '401 • Unauthorized',
    title: 'Authentication Required',
    description:
      'Your sign-in session is missing or has expired. Please authenticate to access this protected Babar Community service.',
    instructions: [
      'Sign in again using your verified Babar Community account.',
      'If you forgot your password, use the OTP reset flow on the login page.',
    ],
    icon: 'lock',
    tone: 'navy',
    actions: ['login-again', 'homepage'],
  },
  '403': {
    key: '403',
    httpStatus: 403,
    codeLabel: '403',
    badge: '403 • Access Denied',
    title: 'Forbidden / Access Denied',
    description:
      'You do not have the required community role or permission to view or perform this action.',
    instructions: [
      'Return to your Member Dashboard or main portal.',
      'If you believe you need elevated access, contact your City or Main Administrator.',
    ],
    icon: 'shield-alert',
    tone: 'red',
    actions: ['return-dashboard', 'contact-support', 'homepage'],
  },
  '404': {
    key: '404',
    httpStatus: 404,
    codeLabel: '404',
    badge: '404 • Not Found',
    title: 'Page Not Found',
    description:
      'The Babar Community page or record you requested could not be found or may have moved.',
    instructions: [
      'Verify the website address for any spelling errors.',
      'Navigate back or explore sections from the Babar Community homepage.',
    ],
    icon: 'search-x',
    tone: 'navy',
    actions: ['homepage', 'go-back', 'visit-help-center'],
  },
  '405': {
    key: '405',
    httpStatus: 405,
    codeLabel: '405',
    badge: '405 • Method Not Allowed',
    title: 'Method Not Allowed',
    description:
      'The requested operation type is not supported on this endpoint or route.',
    instructions: [
      'Use the standard interface buttons instead of manually submitting a custom request.',
      'Refresh the page and try again.',
    ],
    icon: 'ban',
    tone: 'amber',
    actions: ['go-back', 'refresh-page', 'homepage'],
  },
  '408': {
    key: '408',
    httpStatus: 408,
    codeLabel: '408',
    badge: '408 • Request Timeout',
    title: 'Request Timed Out',
    description:
      'Your connection took too long to complete the request with the Babar Community server.',
    instructions: [
      'Check that your Wi-Fi or mobile internet connection is stable.',
      'Click Try Again to re-send the request.',
    ],
    icon: 'clock',
    tone: 'amber',
    actions: ['try-again', 'refresh-page', 'homepage'],
  },
  '409': {
    key: '409',
    httpStatus: 409,
    codeLabel: '409',
    badge: '409 • Conflict',
    title: 'Data Conflict Detected',
    description:
      'This action conflicts with an existing record or concurrent update (for example, a duplicate email or already submitted item).',
    instructions: [
      'Refresh the page to load the latest saved information.',
      'Adjust duplicate values before saving again.',
    ],
    icon: 'git-compare',
    tone: 'amber',
    actions: ['refresh-page', 'go-back', 'contact-support'],
  },
  '410': {
    key: '410',
    httpStatus: 410,
    codeLabel: '410',
    badge: '410 • Permanently Removed',
    title: 'Page Permanently Removed',
    description:
      'The requested listing, event, or announcement has been permanently archived or removed and is no longer available.',
    instructions: [
      'Return to the homepage or browse currently active community listings.',
    ],
    icon: 'trash',
    tone: 'navy',
    actions: ['homepage', 'go-back', 'members-directory'],
  },
  '413': {
    key: '413',
    httpStatus: 413,
    codeLabel: '413',
    badge: '413 • File Too Large',
    title: 'Uploaded File Too Large',
    description:
      'The selected photograph or document exceeds the maximum upload size permitted by the platform.',
    instructions: [
      'Compress images to under 5 MB (or documents under 10 MB) and retry.',
      'Use the built-in image cropper to resize profile photographs automatically.',
    ],
    icon: 'file-warning',
    tone: 'amber',
    actions: ['go-back', 'try-again', 'visit-help-center'],
  },
  '415': {
    key: '415',
    httpStatus: 415,
    codeLabel: '415',
    badge: '415 • Unsupported Media Type',
    title: 'Unsupported File Format',
    description:
      'The uploaded file format does not match the accepted types (JPEG, PNG, WebP for photos, or PDF/DOCX for documents).',
    instructions: [
      'Convert the file to JPEG, PNG, WebP, or PDF before uploading again.',
      'Avoid renaming file extensions without converting the actual file.',
    ],
    icon: 'file-x',
    tone: 'amber',
    actions: ['go-back', 'try-again', 'visit-help-center'],
  },
  '422': {
    key: '422',
    httpStatus: 422,
    codeLabel: '422',
    badge: '422 • Validation Error',
    title: 'Validation Error',
    description:
      'One or more submitted fields did not pass Babar Community validation requirements.',
    instructions: [
      'Go back to the form and review any highlighted field messages.',
      'Ensure phone numbers, dates, and required fields are completed accurately.',
    ],
    icon: 'alert-triangle',
    tone: 'amber',
    actions: ['go-back', 'try-again', 'visit-help-center'],
  },
  '429': {
    key: '429',
    httpStatus: 429,
    codeLabel: '429',
    badge: '429 • Too Many Requests',
    title: 'Too Many Requests',
    description:
      'For platform security and stability, rate limits have temporarily paused repeated requests from your connection.',
    instructions: [
      'Please wait 30–60 seconds before trying again.',
      'Avoid clicking submit or refresh repeatedly.',
    ],
    icon: 'gauge',
    tone: 'amber',
    actions: ['try-again', 'homepage'],
  },
  '500': {
    key: '500',
    httpStatus: 500,
    codeLabel: '500',
    badge: '500 • Server Error',
    title: 'Internal Server Error',
    description:
      'An unexpected server issue prevented us from completing your request. Our technical team monitors all reference IDs automatically.',
    instructions: [
      'Click Try Again or return to the Babar Community homepage.',
      'If the issue continues, share the reference ID below with Support.',
    ],
    icon: 'server-crash',
    tone: 'red',
    actions: ['try-again', 'homepage', 'contact-support'],
  },
  '502': {
    key: '502',
    httpStatus: 502,
    codeLabel: '502',
    badge: '502 • Bad Gateway',
    title: 'Upstream Gateway Error',
    description:
      'An upstream platform service returned an invalid response while processing your request.',
    instructions: [
      'Wait a few moments and click Try Again.',
      'Check platform announcements or contact Support if persistent.',
    ],
    icon: 'server-crash',
    tone: 'red',
    actions: ['try-again', 'refresh-page', 'homepage'],
  },
  '503': {
    key: '503',
    httpStatus: 503,
    codeLabel: '503',
    badge: '503 • Service Unavailable',
    title: 'Service Temporarily Unavailable',
    description:
      'The Babar Community Digital Platform service is temporarily unavailable due to maintenance or high traffic load.',
    instructions: [
      'Please try again in a few minutes.',
      'Administrators can still access the Admin Portal to manage platform status.',
    ],
    icon: 'wrench',
    tone: 'navy',
    actions: ['try-again', 'homepage'],
  },
  '504': {
    key: '504',
    httpStatus: 504,
    codeLabel: '504',
    badge: '504 • Gateway Timeout',
    title: 'Gateway Timeout',
    description:
      'The server did not receive a timely response from an internal service while loading this request.',
    instructions: [
      'Click Try Again to retry loading.',
      'If submitting a large report or upload, retry during a calmer window.',
    ],
    icon: 'clock',
    tone: 'red',
    actions: ['try-again', 'homepage', 'contact-support'],
  },

  // =========================================================================
  // 2. SPECIAL WEBSITE ERROR PAGES
  // =========================================================================
  'no-internet': {
    key: 'no-internet',
    httpStatus: null,
    codeLabel: 'OFFLINE',
    badge: 'Connectivity • Offline',
    title: 'No Internet Connection',
    description:
      'Your device appears to be offline. Any unsaved work remains safely in your browser until connectivity returns.',
    instructions: [
      'Verify Wi-Fi or mobile data connectivity on your device.',
      'Click Refresh Page once your internet connection is restored.',
    ],
    icon: 'wifi-off',
    tone: 'navy',
    actions: ['try-again', 'refresh-page', 'homepage'],
  },
  maintenance: {
    key: 'maintenance',
    httpStatus: 503,
    codeLabel: '503',
    badge: 'Maintenance Mode',
    title: 'Scheduled Platform Maintenance',
    description:
      'The Babar Community Digital Platform is temporarily paused for scheduled improvements and security updates.',
    instructions: [
      'Please check back after the scheduled completion time listed below.',
      'Authorized administrators may sign in to manage or conclude maintenance.',
    ],
    icon: 'wrench',
    tone: 'gold',
    actions: ['homepage', 'refresh-page', 'contact-support'],
  },
  'session-expired': {
    key: 'session-expired',
    httpStatus: 401,
    codeLabel: '401',
    badge: 'Session Expired',
    title: 'Your Session Has Expired',
    description:
      'For your account safety, your Babar Community session automatically signed out after inactivity.',
    instructions: [
      'Click Login Again to continue securely.',
    ],
    icon: 'clock',
    tone: 'navy',
    actions: ['login-again', 'homepage'],
  },
  'login-required': {
    key: 'login-required',
    httpStatus: 401,
    codeLabel: '401',
    badge: 'Sign In Required',
    title: 'Login Required',
    description:
      'This community service is available only to signed-in Babar Community members.',
    instructions: [
      'Sign in with your registered email and password, or register a new member account.',
    ],
    icon: 'lock',
    tone: 'navy',
    actions: ['login-again', 'homepage'],
  },
  'account-suspended': {
    key: 'account-suspended',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Account Suspended',
    title: 'Account Deactivated or Suspended',
    description:
      'Your account access has been paused or deactivated by a community administrator.',
    instructions: [
      'Contact your City Administrator or Main Community Support Desk for review.',
    ],
    icon: 'user-x',
    tone: 'red',
    actions: ['contact-support', 'homepage'],
  },
  'email-verification-required': {
    key: 'email-verification-required',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Verification Required',
    title: 'Email Verification Required',
    description:
      'Please verify your registered email address with the 6-digit OTP code before using this portal feature.',
    instructions: [
      'Check your email inbox (or spam folder) for the Babar Community OTP code.',
      'Return to the verification screen to confirm your address.',
    ],
    icon: 'mail-check',
    tone: 'gold',
    actions: ['verify-email', 'login-again', 'contact-support'],
  },
  'permission-required': {
    key: 'permission-required',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Permission Required',
    title: 'Additional Permission Required',
    description:
      'Your account does not currently hold the required authorization or verification level for this action.',
    instructions: [
      'Return to your Member Dashboard or request access from an administrator.',
    ],
    icon: 'shield-alert',
    tone: 'red',
    actions: ['return-dashboard', 'contact-support', 'homepage'],
  },
  'unexpected-error': {
    key: 'unexpected-error',
    httpStatus: 500,
    codeLabel: '500',
    badge: 'Application Error',
    title: 'Unexpected Application Error',
    description:
      'An unexpected error interrupted this view. Our team tracks every incident safely via reference ID.',
    instructions: [
      'Click Try Again to reload cleanly without losing navigation.',
      'Return to the Homepage if the issue persists.',
    ],
    icon: 'server-crash',
    tone: 'red',
    actions: ['try-again', 'homepage', 'contact-support'],
  },
  'empty-search': {
    key: 'empty-search',
    httpStatus: null,
    codeLabel: '0 RESULTS',
    badge: 'Search',
    title: 'No Matching Results Found',
    description:
      'No community members, opportunities, or records matched your current search or filter selection.',
    instructions: [
      'Try clearing city or department filters or using broader keywords.',
    ],
    icon: 'search-x',
    tone: 'navy',
    actions: ['go-back', 'homepage'],
  },
  'no-data': {
    key: 'no-data',
    httpStatus: null,
    codeLabel: 'EMPTY',
    badge: 'No Records',
    title: 'No Data Available Yet',
    description:
      'There are currently no published records available in this section.',
    instructions: [
      'Check back later or return to your dashboard.',
    ],
    icon: 'inbox',
    tone: 'navy',
    actions: ['refresh-page', 'homepage'],
  },
  'invalid-form': {
    key: 'invalid-form',
    httpStatus: 422,
    codeLabel: '422',
    badge: 'Validation',
    title: 'Invalid Form Submission',
    description:
      'Some fields contain missing or invalid information and could not be submitted.',
    instructions: [
      'Go back to the form and correct highlighted fields inline.',
    ],
    icon: 'alert-triangle',
    tone: 'amber',
    actions: ['go-back', 'visit-help-center'],
  },
  'file-upload-failed': {
    key: 'file-upload-failed',
    httpStatus: 400,
    codeLabel: 'UPLOAD',
    badge: 'File Transfer Error',
    title: 'File Upload Failed',
    description:
      'We could not complete uploading your file. Ensure it meets format (JPEG/PNG/WebP/PDF) and size limits and retry.',
    instructions: [
      'Check your internet connection and verify the file size is within limits.',
      'Re-select your file and try uploading again.',
    ],
    icon: 'file-warning',
    tone: 'red',
    actions: ['try-again', 'go-back', 'contact-support'],
  },

  // =========================================================================
  // 3. ADMIN PORTAL SPECIFIC ERRORS
  // =========================================================================
  'admin-permission-denied': {
    key: 'admin-permission-denied',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • Permission Denied',
    title: 'Administrator Permission Denied',
    description:
      'Your administrator account does not hold permission for this management module.',
    instructions: [
      'Return to the Executive Overview or request module access from a Super Admin.',
    ],
    icon: 'shield-alert',
    tone: 'red',
    actions: ['admin-overview', 'go-back', 'contact-support'],
    isAdmin: true,
  },
  'admin-session-expired': {
    key: 'admin-session-expired',
    httpStatus: 401,
    codeLabel: '401',
    badge: 'Admin • Session Expired',
    title: 'Admin Session Expired',
    description:
      'Your administrative session has timed out. Please re-authenticate to resume portal governance.',
    instructions: [
      'Sign in again using your authorized administrator credentials.',
    ],
    icon: 'clock',
    tone: 'navy',
    actions: ['login-again', 'homepage'],
    isAdmin: true,
  },
  'unauthorized-admin-access': {
    key: 'unauthorized-admin-access',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • Unauthorized',
    title: 'Unauthorized Admin Access',
    description:
      'Access to the Community Administration Portal requires verified administrative credentials.',
    instructions: [
      'Return to your Member Dashboard or sign in with an authorized administrator account.',
    ],
    icon: 'lock',
    tone: 'red',
    actions: ['return-dashboard', 'login-again', 'homepage'],
    isAdmin: true,
  },
  'city-access-restricted': {
    key: 'city-access-restricted',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • City Scope',
    title: 'City Access Restricted',
    description:
      'Your administrative scope is limited to your assigned city. Cross-city records cannot be viewed or modified.',
    instructions: [
      'Return to the Admin Portal and filter by your assigned city.',
    ],
    icon: 'map-pin-off',
    tone: 'red',
    actions: ['admin-overview', 'go-back'],
    isAdmin: true,
  },
  'department-permission-restricted': {
    key: 'department-permission-restricted',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • Department Scope',
    title: 'Department Permission Restricted',
    description:
      'Your department manager assignment does not authorize access to this administrative department.',
    instructions: [
      'Navigate only to departments assigned to your role or contact a Super Admin.',
    ],
    icon: 'shield-alert',
    tone: 'red',
    actions: ['admin-overview', 'go-back'],
    isAdmin: true,
  },
  'account-deactivated': {
    key: 'account-deactivated',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • Account Deactivated',
    title: 'Administrator Account Deactivated',
    description:
      'This administrative profile is currently deactivated and cannot perform portal operations.',
    instructions: [
      'Contact the Main Website Administrator or Super Admin regarding account reactivation.',
    ],
    icon: 'user-x',
    tone: 'red',
    actions: ['homepage', 'contact-support'],
    isAdmin: true,
  },
  'administrator-not-found': {
    key: 'administrator-not-found',
    httpStatus: 404,
    codeLabel: '404',
    badge: 'Admin • Not Found',
    title: 'Administrator Profile Not Found',
    description:
      'The requested administrator profile ID does not exist or has been removed from governance records.',
    instructions: [
      'Return to Website Administration to browse active and historical administrators.',
    ],
    icon: 'search-x',
    tone: 'navy',
    actions: ['admin-directory', 'admin-overview'],
    isAdmin: true,
  },
  'invalid-role-assignment': {
    key: 'invalid-role-assignment',
    httpStatus: 422,
    codeLabel: '422',
    badge: 'Admin • Invalid Role',
    title: 'Invalid Role Assignment',
    description:
      'The requested role or permission escalation cannot be applied under Babar Community security rules.',
    instructions: [
      'Only a Super Admin can grant elevated roles. Self-escalation is strictly prohibited.',
    ],
    icon: 'ban',
    tone: 'red',
    actions: ['admin-overview', 'go-back'],
    isAdmin: true,
  },
  'audit-log-access-denied': {
    key: 'audit-log-access-denied',
    httpStatus: 403,
    codeLabel: '403',
    badge: 'Admin • Audit Restricted',
    title: 'Audit Log Access Denied',
    description:
      'Audit logs and security event trails are restricted to authorized governance administrators.',
    instructions: [
      'Return to your permitted modules inside the Administration Portal.',
    ],
    icon: 'lock',
    tone: 'red',
    actions: ['admin-overview', 'go-back'],
    isAdmin: true,
  },
};

export function getErrorDescriptor(codeOrKey: string | number): ErrorDescriptor {
  const key = String(codeOrKey).trim().toLowerCase();
  return ERROR_CATALOG[key] || ERROR_CATALOG['unexpected-error'];
}
