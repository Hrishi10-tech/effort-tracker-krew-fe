import { spserviceMethood } from "../services/spService";
import { amServiceMethood } from "../services/amService";
import { userServiceMethood } from "../services/userService";
import { store } from "../../store/configureStore";
import type {
  EditProjectPayload,
  EditUserPayload,
  ProjectDetail,
  UserData,
} from "../types";

const isAmRole = () =>
  store.getState()?.user?.user?.role?.toUpperCase() === "AM";

export const addDomain = async (data: { [key: string]: string | number | string[] | undefined }) => {
  try {
    const response = isAmRole()
      ? await amServiceMethood.addDomain("/domain", data)
      : await spserviceMethood.addDomain("/domain", data);
    return response.data;
  } catch (error) {
    throw error
   }
};
export const deleteDomain = async (id: string) => {
  try {
    const response = isAmRole()
      ? await amServiceMethood.deleteDomain(`/domain?id=${id}`)
      : await spserviceMethood.deleteDomain(`/domain?id=${id}`);
    return response.data;
  } catch (error) {
    throw error;
  }
};


export const fetchExistDomains=async(
  isShared?: boolean,
  pagination?: { page?: number; limit?: number }
)=>{
  try {
    const url = isShared ? "/list-domains?isShared=true" : "/list-domains"
    const repsonse = isAmRole()
      ? await amServiceMethood.listAllDomain(url, pagination)
      : await spserviceMethood.listAllDomain(url, pagination)
    return repsonse.data
  } catch (error) {
     console.log(error)
  }
}
export const fetchExistProjects=async()=>{
  try {
    const repsonse=await spserviceMethood.listAllProject("/project-domain")
    console.log('response',repsonse.data)
    return repsonse.data; 
  } catch (error) {
     throw error
  }
}
export const fetchAllExistProjects=async(search?:string, pagination?: { page?: number; limit?: number })=>{
  try {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    const repsonse=await userServiceMethood.listProjects(`/list-projects${query}`, pagination)
    return repsonse.data;
  } catch (error) {
     throw error
  }
}

export const fetchUser=async()=>{
  try {
    const response= await spserviceMethood.getOneuser(`/user`)
    return response.data
  } catch (error) {
   throw error
  }
}

export const fetchUserDetails=async(id:string)=>{
  try {
    const response = await spserviceMethood.getUserDetails(
      `/user-details?id=${encodeURIComponent(id)}`
    )
    return response.data.data as import("../../shared/types/User").UserDetails
  } catch (error) {
    throw error
  }
}
export const fetchAllUsers=async()=>{
  try {
    const repsonse=await spserviceMethood.listUser("/list-users")
    return { data: repsonse.data.data.users }
  } catch (error) {
     throw error
  }
}

export interface FetchUsersParams {
  search?: string;
  role?: string;
  project_id?: string;
  isBlocked?: string;
  page?: number;
  limit?: number;
}

export const fetchUsers = async (params: FetchUsersParams = {}) => {
  try {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.role) query.set("role", params.role);
    if (params.project_id) query.set("project_id", params.project_id);
    if (params.isBlocked) query.set("isBlocked", params.isBlocked);
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    const url = `/list-users${qs ? `?${qs}` : ""}`;
    const response = await spserviceMethood.listUser(url);
    return response.data.data as {
      users: import("../../shared/types/User").formUserData[];
      totalRecords: number;
      totalPages: number;
      currentPage: number;
    };
  } catch (error) {
    throw error;
  }
}
export const fetfchTaskCount=async(data:string,role:string,id:number)=>{
  try{
    const repsonse=await spserviceMethood.getTaskCount(`/task-count?role=${role}&date=${data}&id=${id}`)
    return repsonse.data
  }catch(error){
    throw error
  }
}

/** Completed tasks per month, oldest first: [{ month: "Jan", completed: 12 }]. */
export const fetchTaskCompletionTrend = async () => {
  const response = await spserviceMethood.getTaskCount("/task-completion-trend");
  return (response.data?.data ?? []) as { month: string; completed: number }[];
};

export type ActivityItem = { user: string; action: string; task: string; time: string };
export type TeamMemberStats = {
  userId: string;
  name: string;
  assignedProjects: number;
  yetToStart: number;
  inProgress: number;
  completed: number;
  totalHours: string;
  efficiency: number;
  overdue?: number;
  onTimeRate?: number;
  // Shared across managers' domains rather than reporting to one.
  isShared?: boolean;
};

export const fetchRecentActivity = async (limit = 8) => {
  const response = await spserviceMethood.getTaskCount(`/recent-activity?limit=${limit}`);
  return (response.data?.data ?? []) as ActivityItem[];
};

export const fetchTeamPerformance = async () => {
  const response = await spserviceMethood.getTaskCount("/team-performance");
  return (response.data?.data ?? []) as TeamMemberStats[];
};

export type ProjectSlice = { projectId: string | null; name: string; count: number };
export type TasksByProject = { total: number; projects: ProjectSlice[] };

/** Tasks per project, biggest first; past `limit`, the rest come back as one "Other" row. */
export const fetchTasksByProject = async (limit = 4) => {
  const response = await spserviceMethood.getTaskCount(`/tasks-by-project?limit=${limit}`);
  return (response.data?.data ?? { total: 0, projects: [] }) as TasksByProject;
};

export type TeamPerformancePage = {
  members: TeamMemberStats[];
  totalRecords: number;
  totalPages: number;
  currentPage: number;
};

/** One page of the team, already ranked by efficiency (then workload) on the server. */
export const fetchTeamPerformancePage = async (page: number, limit: number) => {
  const response = await spserviceMethood.getTaskCount(`/team-performance?page=${page}&limit=${limit}`);
  return response.data?.data as TeamPerformancePage;
};

export type MyDashboard = {
  counts: {
    totalTasks: number;
    yetToStart: number;
    inProgress: number;
    completed: number;
    blocked: number;
    overdue: number;
    totalHours: string;
  };
  trend: { month: string; completed: number }[];
  projects: TasksByProject;
  activity: ActivityItem[];
  me: TeamMemberStats | null;
};

/** The signed-in person's own numbers, for any role. */
export const fetchMyDashboard = async () => {
  const response = await userServiceMethood.getJson("/my-dashboard");
  return response.data?.data as MyDashboard;
};

export const addProject=async(data:{[key:string]:string|number})=>{
  try {
    const response=await spserviceMethood.addProject("/project",data)
    return response.data
  } catch (error) {
   throw error
    
  }
}


export const fetchProject=async(projectId:string|number)=>{
  const url = `/project?id=${encodeURIComponent(String(projectId))}`
  const response = isAmRole()
    ? await amServiceMethood.getProject(url)
    : await spserviceMethood.getProject(url)
  return response.data?.data as ProjectDetail
}

export const updateProject=async(projectId:string|number,data:EditProjectPayload)=>{
  try {
    const response=await spserviceMethood.updateProject(`/project?id=${encodeURIComponent(String(projectId))}`,data)
    return response.data
  } catch (error) {
    throw error
  }
}
export const edituser=async(data:UserData|EditUserPayload)=>{
  try {
    const response=await spserviceMethood.editUser("/edit-user",data)
    return response.data
  } catch (error) {
    throw error
    
  }
}
export const Deletetuser=async(id:string)=>{
  try {
    const response=await spserviceMethood.deleteUser(`/delete-user?id=${id}`,)
    return response.data
  } catch (error) {
    throw error
    
  }
}
export const UnblockUser=async(id:string)=>{
  try {
    const response=await spserviceMethood.unBlock(`/unBlock-user?id=${id}`,)
    return response.data
  } catch (error) {
    throw error
    
  }
}
export const BlockUser=async(id:string)=>{
  try {
    const response=await spserviceMethood.Block(`/block-user?id=${id}`,)
    return response.data
  } catch (error) {
    throw error

  }
}
export const fetchProjectMembers=async(projectId:string)=>{
  try {
    const response=await spserviceMethood.getProjectMembers(`/project-members?project_id=${projectId}`)
    return response.data
  } catch (error) {
    throw error
  }
}
export const assignProjectMembers=async(projectId:string,userIds:string[])=>{
  try {
    const response=await spserviceMethood.assignProjectMembers("/project-members",{project_id:projectId,user_ids:userIds})
    return response.data
  } catch (error) {
    throw error
  }
}
export const removeProjectMembers=async(projectId:string,userIds:string[])=>{
  try {
    const response=await spserviceMethood.removeProjectMembers("/project-members",{project_id:projectId,user_ids:userIds})
    return response.data
  } catch (error) {
    throw error
  }
}
export const updateProjectStatus=async(projectId:string,status:string)=>{
  try {
    const response=await spserviceMethood.updateProjectStatus(`/project-status?id=${projectId}`,{status})
    return response.data
  } catch (error) {
    throw error
  }
}
export const fetchProjectStats=async()=>{
  try {
    const response=await userServiceMethood.listProjects("/project-stats")
    return response.data
  } catch (error) {
    throw error
  }
}