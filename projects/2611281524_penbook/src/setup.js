import { contentModules, layouts, views } from "./document.js";
import { markdownModule } from "./markdown.js";
import { verticalFlow, scrollView, pagedView } from "./presentation.js";

import { imageModule, svgModule } from "./visual-modules.js";
import { gridLayout } from "./grid.js";
import { canvasView, freeform, horizontalFlow } from "./spatial.js";

contentModules.set("markdown", markdownModule);
contentModules.set("image", imageModule);
contentModules.set("svg", svgModule);
layouts.set("grid", gridLayout);
layouts.set("vertical-flow", verticalFlow);
layouts.set("horizontal-flow", horizontalFlow);
layouts.set("freeform", freeform);
views.set("canvas", canvasView);
views.set("scroll", scrollView);
views.set("paged", pagedView);
