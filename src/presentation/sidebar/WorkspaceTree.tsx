import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { FiBox, FiChevronDown, FiChevronRight, FiHome, FiLayers, FiLock, FiUsers } from "react-icons/fi";
import { workspaceGate } from "../../modules/workspace/data/workspaceHelpers";
import type { Workspace } from "../../modules/user/types";
import { WS_STATUS } from "./sidebarConfig";
import { ActiveGlow, Collapse } from "./sidebarMotion";
import type { SidebarWorkspaces } from "./useSidebarWorkspaces";
import type { SidebarViewProps, WorkspaceGate } from "./types";
import { unreadLabel, useRoomUnread, useWorkspaceUnread } from "../../core/roomUnread";

type GateUser = Parameters<typeof workspaceGate>[1];

interface WorkspaceTreeProps extends Omit<SidebarViewProps, "isCollapsed"> {
  visible: Workspace[];
  user: GateUser;
  state: SidebarWorkspaces;
  here: string;
  workspacePath: (id: string) => string;
  roomPath: (wsId: string, roomId: string) => string;
  notify: (message: string) => void;
}

/** Unseen room-chat messages: a workspace's total, or one room's. Nothing at zero. */
const UnreadCount = ({ n, label }: { n: number; label: string }) =>
  n > 0 ? (
    <span className="sb-tree__unread" title={`${n} unread message${n === 1 ? "" : "s"} in ${label}`}>
      {unreadLabel(n)}
    </span>
  ) : null;

const WorkspaceUnread = ({ id, name }: { id: string; name: string }) => (
  <UnreadCount n={useWorkspaceUnread(id)} label={name} />
);

const RoomUnread = ({ id, name }: { id: string; name: string }) => (
  <UnreadCount n={useRoomUnread(id)} label={name} />
);

const WorkspaceTree = ({
  visible,
  user,
  state,
  here,
  workspacePath,
  roomPath,
  notify,
  pillId,
  onClose,
}: WorkspaceTreeProps) => {
  const { openWs, setOpenWs, roomsOpen, toggleRooms, trees, loadingTree } = state;

  /** Blocks navigation into a closed workspace and explains why; otherwise closes the mobile menu. */
  const guarded = (gate: WorkspaceGate) => (e: MouseEvent) => {
    if (!gate.open) {
      e.preventDefault();
      notify(gate.reason);
      return;
    }
    onClose();
  };

  return (
    <div className="sb-tree">
      {visible.map((ws) => {
        const open = openWs === ws.id;
        const rooms = trees[ws.id]?.rooms ?? [];
        const gate = workspaceGate(ws, user);
        const shut = trees[ws.id]?.locked === true || ws.locked === true;
        const overviewPath = workspacePath(ws.id);
        const toggle = () => setOpenWs(open ? null : ws.id);
        const live = ws.status === "active";

        return (
          <div key={ws.id} className="sb-tree__node">
            <div
              className={`sb-tree__row${open ? " sb-tree__row--open" : ""}`}
              onClick={toggle}
            >
              <span
                className={`sb-tree__icon${live ? " sb-tree__icon--live" : ""}`}
                title={live ? "Active" : undefined}
              >
                <FiBox size={14} />
              </span>

              {gate.open ? (
                <Link
                  to={overviewPath}
                  onClick={onClose}
                  className="sb-tree__name"
                  title={ws.name}
                >
                  {ws.name}
                </Link>
              ) : (
                <button
                  type="button"
                  className="sb-tree__name sb-tree__name--shut"
                  title={gate.reason}
                  onClick={(e) => {
                    e.stopPropagation();
                    notify(gate.reason);
                  }}
                >
                  {ws.name}
                </button>
              )}

              {ws.visibility === "private" && (
                <span
                  className="sb-tree__lock"
                  title="Private — members sign in with the workspace code"
                >
                  <FiLock size={10} />
                </span>
              )}

              <WorkspaceUnread id={ws.id} name={ws.name} />

              {!live && (
                <span className={`sb-tree__pill sb-tree__pill--${ws.status}`}>
                  {WS_STATUS[ws.status] ?? ws.status}
                </span>
              )}

              <button
                type="button"
                className={`sb-tree__caret${open ? " sb-tree__caret--open" : ""}`}
                title={open ? "Collapse" : "Expand"}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
              >
                <FiChevronRight size={12} />
              </button>
            </div>

            <Collapse open={open}>
              <div className="sb-tree__kids">
                {shut ? (
                  <Link
                    to={overviewPath}
                    onClick={onClose}
                    className="sb-tree__leaf sb-tree__leaf--shut"
                    title="Enter the workspace key to open this workspace"
                  >
                    <FiLock size={13} />
                    Enter workspace key
                  </Link>
                ) : (
                  <>
                    <Link
                      to={overviewPath}
                      onClick={guarded(gate)}
                      className={`sb-tree__leaf${
                        here === overviewPath ? " sb-tree__leaf--active" : ""
                      }`}
                    >
                      {here === overviewPath && <ActiveGlow layoutId={pillId} />}
                      <FiHome size={13} />
                      Overview
                    </Link>

                    <button
                      type="button"
                      className="sb-tree__leaf sb-tree__leaf--branch"
                      onClick={toggleRooms}
                    >
                      <FiUsers size={13} />
                      Rooms
                      <span
                        className={`sb-tree__leaf-caret${
                          roomsOpen ? " sb-tree__leaf-caret--open" : ""
                        }`}
                      >
                        <FiChevronDown size={11} />
                      </span>
                    </button>

                    <Collapse open={roomsOpen} duration={0.16}>
                      <div className="sb-tree__rooms">
                        {rooms.map((room) => {
                          const to = roomPath(ws.id, room.id);
                          return (
                            <Link
                              key={room.id}
                              to={to}
                              onClick={guarded(gate)}
                              title={gate.open ? room.name : gate.reason}
                              className={`sb-tree__room${
                                here === to ? " sb-tree__room--active" : ""
                              }`}
                            >
                              {here === to && <ActiveGlow layoutId={pillId} />}
                              <span className="sb-tree__dot" />
                              <span className="sb-tree__room-name">{room.name}</span>
                              <RoomUnread id={room.id} name={room.name} />
                            </Link>
                          );
                        })}
                        {rooms.length === 0 && (
                          <p className="sb-tree__none">
                            {loadingTree ? "Loading…" : "No rooms"}
                          </p>
                        )}
                      </div>
                    </Collapse>
                  </>
                )}
              </div>
            </Collapse>
          </div>
        );
      })}

      {visible.length === 0 && <p className="sb-tree__none">No workspaces yet</p>}
    </div>
  );
};

const WorkspaceDot = ({ id }: { id: string }) =>
  useWorkspaceUnread(id) > 0 ? <span className="sb-rail__dot" /> : null;

const RoomNode = ({ id, to, name, here, onClick }: {
  id: string;
  to: string;
  name: string;
  here: boolean;
  onClick: (e: MouseEvent) => void;
}) => (
  <Link
    to={to}
    onClick={onClick}
    title={name}
    className={`sb-rail__room${here ? " sb-rail__room--here" : ""}${
      useRoomUnread(id) > 0 ? " sb-rail__room--unread" : ""
    }`}
  />
);

/**
 * The collapsed sidebar's stand-in for the tree: a "Workspaces" root with one
 * branch per workspace, each going straight to its overview. The workspace you
 * are in hangs its rooms below it as nodes on a line.
 */
export const WorkspaceRail = ({
  visible,
  user,
  state,
  here,
  workspacePath,
  roomPath,
  notify,
  onClose,
}: Omit<WorkspaceTreeProps, "pillId">) => {
  const activeId = new URLSearchParams(here.split("?")[1] ?? "").get("ws");

  return (
    <div className="sb-rail">
      <span className="sb-rail__root" title="Workspaces">
        <FiLayers size={15} />
      </span>

      <div className="sb-rail__kids">
        {visible.map((w) => {
          const gate = workspaceGate(w, user);
          const inside = activeId === w.id;
          const shut = state.trees[w.id]?.locked === true || w.locked === true;
          const rooms = inside && gate.open && !shut ? state.trees[w.id]?.rooms ?? [] : [];
          const guarded = (e: MouseEvent) => {
            if (!gate.open) {
              e.preventDefault();
              notify(gate.reason);
              return;
            }
            onClose();
          };

          return (
            <div key={w.id} className="sb-rail__kid">
              <Link
                to={workspacePath(w.id)}
                onClick={guarded}
                title={gate.open ? w.name : `${w.name} — ${gate.reason}`}
                className={`sb-rail__ws${w.status === "active" ? " sb-rail__ws--live" : ""}${
                  inside ? " sb-rail__ws--here" : ""
                }${gate.open ? "" : " sb-rail__ws--shut"}`}
              >
                <FiBox size={14} />
                <WorkspaceDot id={w.id} />
              </Link>

              {rooms.length > 0 && (
                <div className="sb-rail__rooms">
                  {rooms.map((room) => {
                    const to = roomPath(w.id, room.id);
                    return (
                      <RoomNode
                        key={room.id}
                        id={room.id}
                        to={to}
                        name={room.name}
                        here={here === to}
                        onClick={guarded}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default WorkspaceTree;
