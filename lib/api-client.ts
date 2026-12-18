export async function request<T = any>(path: string, data?: unknown): Promise<T> {
  const response=await fetch(`/api/${path}`,{
    method:data === undefined ? 'GET':'POST',
    credentials:'same-origin',
    headers:data === undefined ? {} : {'Content-Type':'application/json','X-Broplay-Request':'1'},
    body:data === undefined ? undefined : JSON.stringify(data),
  });
  const result=await response.json().catch(()=>({error:'The server is unavailable. Please try again.'}));
  if(!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}
