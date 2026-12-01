import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Mail, Calendar, MessageSquare } from 'lucide-react';
import useAuthStore from '../store/authstore';

const ContactMessages = () => {
  const user = useAuthStore((state) => state.user);
  const invalidateSession = useAuthStore((state) => state.invalidateSession);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (!user) {
      setContacts([]);
      setLoading(false);
      return undefined;
    }

    let active = true;
    setContacts([]);
    setLoading(true);
    setError(null);

    const fetchContacts = async () => {
      try {
        const response = await axios.get('/api/contacts');
        if (active) {
          setContacts(response.data);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        const status = error.response?.status;
        if (status === 401) {
          setContacts([]);
          invalidateSession({ broadcast: true });
          setError('Please sign in to view contact messages.');
        } else if (status === 403) {
          setContacts([]);
          setError('You do not have permission to view contact messages.');
        } else {
          setError('Unable to load contact messages. Please try again later.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchContacts();
    return () => {
      active = false;
    };
  }, [user, invalidateSession]);

  const filteredContacts = contacts.filter(contact => {
    if (filter === 'all') return true;
    return contact.status === filter;
  });

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className='min-h-screen bg-black text-white flex items-center justify-center'>
        <div className='text-xl'>Loading contact messages...</div>
      </div>
    );
  }

  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-7xl mx-auto px-4 py-20'>
        <div className='flex justify-between items-center mb-8'>
          <h1 className='text-4xl font-bold'>Contact Messages</h1>
          <div className='flex gap-2'>
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-2 rounded ${filter === 'all' ? 'bg-red-600' : 'bg-gray-700'}`}
            >
              All ({contacts.length})
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-4 py-2 rounded ${filter === 'unread' ? 'bg-red-600' : 'bg-gray-700'}`}
            >
              Unread ({contacts.filter(c => c.status === 'unread').length})
            </button>
          </div>
        </div>

        {error ? (
          <div className='text-center py-20' role='alert'>
            <p className='text-xl text-red-400'>{error}</p>
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className='text-center py-20'>
            <MessageSquare className='w-16 h-16 mx-auto mb-4 text-gray-600' />
            <p className='text-xl text-gray-400'>No messages yet</p>
          </div>
        ) : (
          <div className='space-y-4'>
            {filteredContacts.map((contact) => (
              <div
                key={contact._id}
                className={`bg-[#1a1a1a] p-6 rounded-lg border-l-4 ${
                  contact.status === 'unread' ? 'border-red-600' : 'border-gray-600'
                }`}
              >
                <div className='flex justify-between items-start mb-4'>
                  <div>
                    <h3 className='text-xl font-bold mb-1'>{contact.subject}</h3>
                    <div className='flex items-center gap-4 text-sm text-gray-400'>
                      <div className='flex items-center gap-1'>
                        <Mail className='w-4 h-4' />
                        <span>{contact.email}</span>
                      </div>
                      <div className='flex items-center gap-1'>
                        <Calendar className='w-4 h-4' />
                        <span>{formatDate(contact.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <div className={`px-3 py-1 rounded text-xs font-semibold ${
                    contact.status === 'unread' ? 'bg-red-600' : 'bg-gray-600'
                  }`}>
                    {contact.status.toUpperCase()}
                  </div>
                </div>
                
                <div className='mb-3'>
                  <span className='text-gray-400 text-sm'>From: </span>
                  <span className='font-semibold'>{contact.name}</span>
                </div>

                <div className='bg-[#2d2d2d] p-4 rounded'>
                  <p className='text-gray-300 whitespace-pre-wrap'>{contact.message}</p>
                </div>

                <div className='mt-4 flex gap-2'>
                  <a
                    href={`mailto:${contact.email}?subject=Re: ${contact.subject}`}
                    className='bg-red-600 hover:bg-red-700 px-4 py-2 rounded text-sm transition-colors'
                  >
                    Reply via Email
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactMessages;
