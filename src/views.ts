// The views EDGEdirector registers, in the order package.json lists them under its activity bar
// container. A unit test checks the two agree.

/** The view ids, as package.json's `contributes.views.edgedirector` names them. */
export const VIEWS = ["edgedirector.desk", "edgedirector.sets", "edgedirector.library", "edgedirector.animations"] as const;
