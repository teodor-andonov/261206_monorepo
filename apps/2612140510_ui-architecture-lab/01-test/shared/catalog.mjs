export const stacks=[
["A","Vanilla HTML / CSS / JS","assets/native.html"],
["C","Native Web Components","assets/components.html"],
["D","Basecoat (experimental parity)","assets/basecoat.html"],
["E","shadcn-html (experimental parity)","assets/shadcn-html.html"],
["F","Franken UI (experimental parity)","assets/franken.html"],
["G","Vanilla + UI SDK (experimental parity)","assets/sdk.html"],
["H","React + CSS (experimental parity)","assets/react.html"],
["I","React + shadcn + Base UI (experimental parity)","assets/react-base.html"],
["J","React + shadcn + UI SDK (experimental parity)","assets/react-sdk.html"]
];
export const examples=[
["button","Button","A native button already provides focus, keyboard activation and click events. JS defines what happens on activation."],
["inputs","Text and number inputs","Input elements keep editable values. An input event reports a change; application state is data you choose to retain."],
["select","Dropdown","A select element uses the browser's built-in menu, selection and keyboard behaviour."],
["search","Searchable select","A custom input filters options and manages focus, active options and selection. This requires more interaction code than a native select."],
["tabs","Tabs","The selected tab is a state value. Changing it updates the visible content and selected styling."],
["tooltip","Tooltip","CSS can show a description on hover and focus. Complex positioning and touch behaviour can require JS."],
["context","Context menu","A context menu responds to right click or keyboard activation; it must be positioned, dismissed and navigable."],
["dialog","Dialog","Native dialog supplies modal top-layer rendering, focus and Escape dismissal. Application code opens it and acts on confirmation."],
["accordion","Accordion","Native details/summary can expand and collapse content without custom JavaScript."],
["palette","Command palette","Search and keyboard navigation invoke application commands. This is more than styling."],
["resize","Resizable panels","Pointer events and keyboard controls update panel sizes. CSS lays out the resulting widths."],
["tree","Hierarchy","A tree needs expansion state, selection, keyboard navigation and a relationship between parent and child."],
["multi","Multi-selection","Single, modifier and range selection operate on object identifiers, not just coloured elements."],
["reorder","Reordering","Drag/drop and keyboard alternatives alter the ordered data model, then render its new order."],
["ide","Miniature architectural IDE","The explorer, canvas and inspector reflect one model. Selection changes view state, editing changes object data, and history tracks edits."]
];
export const lessons=[
["HTML","button","HTML defines elements and semantics. A button is already an interactive element; no UI library is needed for basic activation."],
["CSS","tooltip","CSS defines appearance, layout and some interaction states. It does not store domain data or implement application commands."],
["JavaScript and events","inputs","JavaScript responds to browser events, changes data and updates the DOM. Open Events and State while typing."],
["DOM and rendering","tabs","The DOM is the live tree of nodes in the browser. It is not the same as your source file. Switch tabs and inspect DOM and Rendering."],
["Components","accordion","A component groups markup, styling and behaviour into a reusable unit. Native HTML already has several useful components."],
["Application state","multi","State is data describing the current situation. A view reads state and user interactions modify it."],
["Shared data and history","ide","An object model can remain independent of the frontend. The canvas, explorer and inspector all read it."],
["Interaction libraries","search","An interaction library may provide the behaviour of a searchable select while you decide how it looks. Compare the real Basecoat, shadcn-html, Franken UI and UI SDK variants. Their actual APIs handle interactions, while the application still owns the model and commands."],
["Frameworks and Web Components","ide","Select C and compare with A. Custom elements use connectedCallback, properties and custom events; the button uses an open Shadow DOM and a slot. G uses UI SDK custom elements; H uses React function components and hooks. Compare actual implementations, and I/J use actual copied shadcn registry components on Base UI and UI SDK."],
["Design systems and dependencies","resize","A design system specifies reusable visual and interaction conventions. A library supplies code; build dependencies transform code before publication. This lab uses a neutral reference, not the unfinished TA design system."]
];
