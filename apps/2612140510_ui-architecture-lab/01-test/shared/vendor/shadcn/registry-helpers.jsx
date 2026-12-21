// Lab import resolution for upstream registry placeholders; not upstream source.
import React from "react";
import {clsx} from "clsx";
import {twMerge} from "tailwind-merge";
import {XIcon,ChevronDownIcon,ChevronUpIcon,ChevronRightIcon,CheckIcon,SearchIcon} from "lucide-react";
export function cn(...inputs){return twMerge(clsx(inputs))}
const icons={XIcon,ChevronDownIcon,ChevronUpIcon,ChevronRightIcon,CheckIcon,SearchIcon};
export function IconPlaceholder({lucide,tabler,hugeicons,phosphor,remixicon,...props}){const Icon=icons[lucide];return Icon?<Icon size={14} aria-hidden="true" {...props}/>:null}
