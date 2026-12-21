import { Toast as BaseToast } from '@base-ui/react/toast';
import type { ToastManager as BaseToastManager } from '@base-ui/react/toast';
import { CloseIcon } from '../../icons/CloseIcon';
import { IconButton } from '../IconButton/IconButton';
import { usePortalContainer } from '../ThemeScope/PortalContainerContext';
import popupStyles from '../../styles/popup.module.css';
import styles from './ToastRegion.module.css';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /**
   * The manager's data payload, spread into Base UI's `add()`, which expects
   * `title`/`description`; kept as `title` rather than the library's `heading` convention
   * because the cross-repository Bridge contract carries the same `title: string`.
   */
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Milliseconds before the toast dismisses itself. `0` keeps it until it is closed. */
  timeout?: number;
  /** `high` also mirrors the toast into a hidden `role="alert"` region, so it interrupts. */
  priority?: 'low' | 'high';
  /** Reusing an id updates that toast in place and restarts its dismiss timer. */
  id?: string;
  action?: ToastAction;
  /**
   * A second button after `action`, such as Undo; with both, the buttons share a row under the text.
   * Pressing it runs `onClick` and closes the toast; `action` leaves closing to its handler, as before.
   */
  secondaryAction?: ToastAction;
}

/** What the manager keeps in a toast's `data`, for the parts Base UI has no field for. */
interface ToastData {
  secondaryAction?: ToastAction;
}

/**
 * The object a host hands to a remote so the remote can raise a toast in the host's single
 * viewport. Deliberately narrower than Base UI's own manager: `title` and `description` are
 * `string`, not `ReactNode`, because an element authored in a remote would render inside the
 * host's React root and under the host's CSS.
 */
export interface ToastManager {
  add: (options: ToastOptions) => string;
  /**
   * Closes one toast by id. Omitting `toastId` closes every toast in the store (Base UI's
   * `closeAll` path) — a caller that wants a no-op must pass an id.
   */
  close: (toastId?: string) => void;
  update: (toastId: string, options: Omit<Partial<ToastOptions>, 'id'>) => void;
  /**
   * The Base UI manager `ToastRegion` subscribes to. Not part of the surface a remote is given —
   * the Bridge contract declares only `add`, `close` and `update`.
   */
  readonly baseManager: BaseToastManager;
}

function toBaseOptions(options: Partial<ToastOptions>) {
  const { tone, action, secondaryAction, ...rest } = options;
  return {
    ...rest,
    ...(tone === undefined ? {} : { type: tone }),
    ...(action === undefined
      ? {}
      : { actionProps: { children: action.label, onClick: action.onClick } }),
    ...(secondaryAction === undefined ? {} : { data: { secondaryAction } satisfies ToastData }),
  };
}

/**
 * Creates a toast manager outside React. It is a plain object over a listener set: no context,
 * no hooks, no module-identity requirement — which is exactly why it survives the trip across
 * the Bridge into a remote's separate React root, where a provider's context could not.
 *
 * A call made while no `ToastRegion` is mounted is dropped: `add` still returns an id, and the
 * toast is never shown.
 */
export function createToastManager(): ToastManager {
  const baseManager = BaseToast.createToastManager();
  return {
    baseManager,
    add: (options) => baseManager.add(toBaseOptions(options)),
    close: (toastId) => {
      baseManager.close(toastId);
    },
    update: (toastId, options) => {
      baseManager.update(toastId, toBaseOptions(options));
    },
  };
}

/** The screen edge a `ToastRegion`'s stack docks to. */
export type ToastPlacement = 'bottom' | 'top';

/** Base UI's own default is `['down', 'right']`, so a bottom stack passes nothing and keeps it. */
const topSwipeDirection: ('up' | 'right')[] = ['up', 'right'];

export interface ToastRegionProps {
  /** The manager this region renders. One region per manager, and one manager per page. */
  manager: ToastManager;
  /** The landmark's accessible name. */
  label?: string;
  /** How many toasts are on screen at once; the rest wait, marked `data-limited`. */
  limit?: number;
  /** Default milliseconds before a toast dismisses itself. `0` keeps every toast until closed. */
  timeout?: number;
  /** The accessible name of each toast's close control. */
  closeLabel?: string;
  /**
   * Which screen edge the stack docks to. At `'top'` it peeks and fans downward and a toast swipes
   * away up or right; the landmark carries the value as `data-placement`. At `'top'`, a rule of
   * your own on the region must not set `bottom`: a heavier selector would win over `bottom: auto`
   * and stretch the region.
   */
  placement?: ToastPlacement;
  /**
   * Added to the landmark's own classes. A class here is also where a consumer sets the edge
   * colours, four custom properties that inherit, so any ancestor of the portal container works
   * as well: `--toast-edge-info`, `--toast-edge-success`, `--toast-edge-warning` and
   * `--toast-edge-danger` paint the start edge of that tone's toast. Each defaults to the tone's
   * own colour token, and a toast with no tone keeps its neutral edge.
   */
  className?: string;
  /** Any `data-*` attribute, written onto the landmark: the element with `role="region"`. */
  [dataAttribute: `data-${string}`]: string | number | boolean | undefined;
}

/**
 * `Toast.Title`, `Toast.Description` and `Toast.Action` each render `null` when the toast
 * carries no such field, so all four parts are rendered unconditionally and the manager's
 * options decide what appears. The secondary action has no Base UI part, so it is a plain
 * button, drawn only when the toast carries one.
 */
function ToastList({ closeLabel, placement }: { closeLabel: string; placement: ToastPlacement }) {
  const { toasts, close } = BaseToast.useToastManager<ToastData>();
  return toasts.map((toastObject) => {
    const secondaryAction = toastObject.data?.secondaryAction;
    const hasTwoActions = toastObject.actionProps !== undefined && secondaryAction !== undefined;
    return (
      <BaseToast.Root
        key={toastObject.id}
        toast={toastObject}
        className={styles.toast}
        swipeDirection={placement === 'top' ? topSwipeDirection : undefined}
        data-two-actions={hasTwoActions ? '' : undefined}
      >
        <BaseToast.Content className={styles.content}>
          <BaseToast.Title className={styles.heading} />
          <BaseToast.Description className={styles.description} />
        </BaseToast.Content>
        <BaseToast.Action className={styles.action} />
        {secondaryAction === undefined ? null : (
          <button
            type="button"
            className={styles.action}
            onClick={() => {
              secondaryAction.onClick();
              close(toastObject.id);
            }}
          >
            {secondaryAction.label}
          </button>
        )}
        {/* The library's own control, rendered through Base UI's `render` prop so the toast keeps
          exactly one close button's worth of styling. Base UI's props merge onto it, including
          the `aria-hidden` it sets while the stack is collapsed and unfocused; `IconButton`
          applies `aria-label` after that merge, so `closeLabel` still names the control. */}
        <BaseToast.Close
          render={
            <IconButton
              label={closeLabel}
              variant="ghost"
              size="sm"
              className={hasTwoActions ? styles.close : undefined}
            >
              <CloseIcon />
            </IconButton>
          }
        />
      </BaseToast.Root>
    );
  });
}

/**
 * The whole toast apparatus as one component: provider, portal and viewport together, so no
 * consumer can mount a second viewport by accident. That matters because it is the viewport —
 * not the provider — that renders the `role="region"` landmark, the hidden `role="alert"` mirror
 * for high-priority toasts, and four window-level listeners. Two of them overlap in the same
 * screen corner, and the last-committed one silently wins.
 */
export function ToastRegion({
  manager,
  label = 'Notifications',
  limit = 3,
  timeout = 5000,
  closeLabel = 'Close',
  placement = 'bottom',
  className,
  ...dataAttributes
}: ToastRegionProps) {
  const container = usePortalContainer();
  return (
    <BaseToast.Provider toastManager={manager.baseManager} limit={limit} timeout={timeout}>
      <BaseToast.Portal container={container}>
        <BaseToast.Viewport
          {...dataAttributes}
          className={[popupStyles.toastLayer, styles.viewport, className].filter(Boolean).join(' ')}
          aria-label={label}
          data-placement={placement}
        >
          <ToastList closeLabel={closeLabel} placement={placement} />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  );
}
