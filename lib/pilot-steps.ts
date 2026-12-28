export const worksheets = [
  {
    name: 'First day setup',
    steps: [
      'Find the setup guide from the LibreBarber project page.',
      'Choose a test installation and reach the sign-in screen.',
      'Sign in as the test owner. Find the shop setup guide.',
      'Set a fictional name, opening hours and service price.',
      'Add a barber and verify a time appears on the customer booking page.',
      'Check a sample booking on the staff calendar. Leave real payments switched off.',
    ],
  },
  {
    name: 'Shop owner pilot',
    steps: [
      'Start a shift with an empty drawer.',
      'Book a sample guest for a regular haircut.',
      'Check the guest in and start the haircut.',
      'Finish the visit. Find the price with one jar of clay.',
      'Take the exact amount in cash. Check the remaining stock.',
      'Count the drawer and finish the shift. Check that it balances.',
      'Repeat with a verified digital payment. Close the drawer with no cash.',
    ],
  },
  {
    name: 'Device check',
    steps: [
      'Install the shop from the browser. Launch it from the new icon.',
      'Increase text size and select a service without scrolling sideways.',
      'Use a screen reader to choose an appointment time and hear the selected date.',
      'Open the keyboard and enter a sample name. Check that you can still reach Continue.',
      'Scan the lobby code and check in with a test appointment.',
      'Turn on Data saver in the footer. Go offline before submitting. Reconnect and check the schedule.',
      'Receive a test reminder on a consenting device, open it and disable reminders.',
      'Close the app and reopen it. Confirm you can reach your bookings.',
    ],
  },
]

export const reasons = [
  'Could not find the action',
  'Unclear wording',
  'Hard to read or tap',
  'Connection issue',
  'Feature unavailable',
  'Unexpected result',
] as const
