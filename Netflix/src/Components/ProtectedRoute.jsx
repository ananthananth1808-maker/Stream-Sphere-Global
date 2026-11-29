import { Navigate } from "react-router-dom";
import useAuthStore from "../store/authstore";

const ProtectedRoute = ({ children, requiredRole }) => {
    const { user, authLoading } = useAuthStore();

    if (authLoading) {
        return (
            <div className="flex items-center justify-center h-screen bg-black">
                <span className="text-xl text-red-500 animate-pulse">
                    Loading...
                </span>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/signin" replace />;
    }

    if (requiredRole && user.role !== requiredRole) {
        return <Navigate to="/" replace />;
    }

    return children;
};

export default ProtectedRoute;