import {
  createElement,
  forwardRef,
  Fragment,
  memo,
  scoped,
  startTransition,
  StrictMode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "./runtime.ts"

const act = <A>(run: () => A): A => scoped(run)

const version = "19.2.8"

export {
  act,
  createElement,
  forwardRef,
  Fragment,
  memo,
  startTransition,
  StrictMode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  version
}

export default {
  act,
  createElement,
  forwardRef,
  Fragment,
  memo,
  startTransition,
  StrictMode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  version
}
