// The class names of all settings stylesheets as one object, used by the settings
// components. No class is defined in two files, so the order of merging is safe.

import view from "./settings-view.module.css";
import section from "./settings-section.module.css";
import editor from "./settings-editor.module.css";
import templates from "./settings-templates.module.css";
import account from "./settings-account.module.css";
import shortcuts from "./settings-shortcuts.module.css";

const styles = {
  ...view,
  ...section,
  ...editor,
  ...templates,
  ...account,
  ...shortcuts,
};

export default styles;
