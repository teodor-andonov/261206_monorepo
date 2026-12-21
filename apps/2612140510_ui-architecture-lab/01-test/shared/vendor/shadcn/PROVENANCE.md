# Upstream shadcn registry

Unmodified TSX files from https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/registry/bases/{base,ui-sdk}/ui, MIT. Registry has both Base UI and UI SDK families at this revision. The lab uses esbuild to compile these copied upstream TSX files, while all lab-authored components are JS/JSX. Registry import aliases and icon placeholders are resolved at build time; lab CSS supplies the neutral reference styling rather than running a separate Tailwind theme. The upstream code remains inspectable, including its original class strings.
