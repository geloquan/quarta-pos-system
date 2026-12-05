export interface AuthenticatedUser {
    id: number;
    name: string;
    role: string;
}

export interface AuthProps {
    auth?: {
        user?: AuthenticatedUser | null;
    };
}
