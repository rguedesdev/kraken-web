const PUBLIC_GRAPHQL_URL =
  process.env.NEXT_PUBLIC_GRAPHQL_URL ?? "http://localhost:5000/graphql";

function graphqlUrls() {
  if (typeof window !== "undefined") return [PUBLIC_GRAPHQL_URL];

  // No SSR o Next roda dentro do container: localhost seria o próprio
  // frontend. GRAPHQL_URL pode sobrescrever o gateway da bridge em produção.
  return [process.env.GRAPHQL_URL ?? "http://172.17.0.1:5000/graphql"];
}

interface GraphQLErrorResponse {
  message?: string;
  extensions?: { code?: string };
}

function userFacingGraphQLError(message: string) {
  const technicalError = /Only servers in a sharded cluster|active transaction number|Transaction numbers are only allowed|MongoServerError|MongoNetworkError|WriteConflict|NoSuchTransaction|Failed to fetch|NetworkError|Load failed|ECONN|ETIMEDOUT|EAI_AGAIN|TypeError|SyntaxError|JSON|GraphQL|HTTP\s*\d|status code|permission denied|Cannot\s|undefined|null|\/graphql|https?:\/\//i.test(message);
  if (!technicalError) return message;
  console.error("Erro técnico retornado pelo GraphQL:", message);
  return "Não foi possível concluir a operação agora. Tente novamente.";
}

export class GraphQLRequestError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "GraphQLRequestError";
    this.code = code;
  }
}

export async function graphqlRequest<T>(
  query: string,
  variables: Record<string, unknown> = {},
  token?: string | null,
): Promise<T> {
  let requestToken = token;
  if (typeof window === "undefined" && token === undefined) {
    const { cookies } = await import("next/headers");
    requestToken = (await cookies()).get("tako_auth_token")?.value ?? null;
  }
  let response: Response | null = null;
  let connectionError: unknown;

  for (const url of graphqlUrls()) {
    try {
      response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
        },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
      });
      break;
    } catch (error) {
      connectionError = error;
    }
  }

  if (!response) {
    console.error("Não foi possível alcançar o GraphQL:", connectionError);
    throw new Error("Não foi possível conectar ao servidor de dados.");
  }

  const payload = (await response.json().catch(() => null)) as
    | { data?: T; errors?: GraphQLErrorResponse[] }
    | null;

  if (!response.ok || payload?.errors?.length || !payload?.data) {
    throw new GraphQLRequestError(
      userFacingGraphQLError(payload?.errors?.[0]?.message ?? "Não foi possível se comunicar com o servidor."),
      payload?.errors?.[0]?.extensions?.code,
    );
  }

  return payload.data;
}
