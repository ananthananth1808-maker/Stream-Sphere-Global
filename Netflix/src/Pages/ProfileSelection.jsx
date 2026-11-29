import React from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../store/authstore";
import profile_img from "../assets/profile_img.png";

const ProfileSelection = () => {
    const navigate = useNavigate();
    const { user, addProfile, deleteProfile, selectProfile } = useAuthStore();
    const [isManaging, setIsManaging] = React.useState(false);

    const handleProfileSelect = (profileId) => {
        if (isManaging) return;
        selectProfile(profileId);
        navigate("/");
    };

    const handleAddProfile = async () => {
        const name = prompt("Enter profile name:");
        if (name) {
            await addProfile(name, profile_img);
        }
    };

    const handleDeleteProfile = async (e, profileId) => {
        e.stopPropagation();
        if (window.confirm("Delete this profile?")) {
            await deleteProfile(profileId);
        }
    };

    return (
        <div className="min-h-screen bg-[#141414] text-white flex flex-col items-center justify-center">
            <h1 className="text-5xl font-medium mb-10">{isManaging ? "Manage Profiles:" : "Who's watching?"}</h1>
            <div className="flex gap-6 flex-wrap justify-center">
                {/* Primary User Profile */}
                <div
                    onClick={() => handleProfileSelect(null)}
                    className="group flex flex-col items-center cursor-pointer"
                >
                    <div className="w-32 h-32 md:w-40 md:h-40 relative rounded-md overflow-hidden border-2 border-transparent group-hover:border-white transition-all">
                        <img src={profile_img} alt="Profile" className="w-full h-full object-cover" />
                        {isManaging && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                <span className="text-white text-xs text-center px-1">Main cannot be deleted</span>
                            </div>
                        )}
                    </div>
                    <span className="mt-4 text-gray-400 group-hover:text-white text-xl">{user?.username}</span>
                </div>

                {/* Additional Profiles */}
                {user?.profiles?.map((p) => (
                    <div
                        key={p._id}
                        onClick={() => handleProfileSelect(String(p._id))}
                        className="group flex flex-col items-center cursor-pointer relative"
                    >
                        <div className="w-32 h-32 md:w-40 md:h-40 relative rounded-md overflow-hidden border-2 border-transparent group-hover:border-white transition-all">
                            <img src={p.image || profile_img} alt={p.name} className="w-full h-full object-cover" />
                            {isManaging && (
                                <div
                                    onClick={(e) => handleDeleteProfile(e, p._id)}
                                    className="absolute inset-0 bg-black/60 flex items-center justify-center hover:bg-black/80 transition-colors"
                                >
                                    <div className="w-10 h-10 rounded-full border-2 border-white flex items-center justify-center">
                                        <span className="text-2xl">×</span>
                                    </div>
                                </div>
                            )}
                        </div>
                        <span className="mt-4 text-gray-400 group-hover:text-white text-xl">{p.name}</span>
                    </div>
                ))}

                {/* Add Profile Button */}
                {!isManaging && (user?.profiles?.length || 0) < 4 && (
                    <div
                        onClick={handleAddProfile}
                        className="flex flex-col items-center cursor-pointer opacity-50 hover:opacity-100"
                    >
                        <div className="w-32 h-32 md:w-40 md:h-40 rounded-md bg-gray-800 flex items-center justify-center text-6xl text-gray-400 border-2 border-transparent hover:border-white transition-all">
                            +
                        </div>
                        <span className="mt-4 text-gray-400 text-xl">Add Profile</span>
                    </div>
                )}
            </div>

            <button
                onClick={() => setIsManaging(!isManaging)}
                className={`mt-20 border px-8 py-2 text-xl uppercase tracking-widest transition-all ${isManaging ? "bg-white text-black border-white" : "border-gray-400 text-gray-400 hover:border-white hover:text-white"
                    }`}
            >
                {isManaging ? "Done" : "Manage Profiles"}
            </button>
        </div>
    );
};

export default ProfileSelection;
