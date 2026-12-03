# Design markup parts (read-only reference)
Each folder is one screen from the design export, with the inline CSS and scripts removed and the markup split into parts under 10,000 characters (a comment at the top of each part names the screen and the parent it sits in). Classes are Tailwind utilities that use the theme in ../tailwind.theme.js. Rebuild each screen as one responsive React component; do not copy the prototype extras listed in ../CORRECTIONS.md.
Folder names are misleading in two places: contractor_desk_2 is the Users and packages screen; holidays_test_clock_mobile_2 is the Test clock screen (mobile).
contractor_list is the contractor home screen; in the original export it sits in the folder users_and_packages (the export swapped two folder names).
