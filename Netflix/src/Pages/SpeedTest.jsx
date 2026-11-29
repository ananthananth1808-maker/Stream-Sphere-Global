import React, { useState } from 'react';
import toast from 'react-hot-toast';

const SpeedTest = () => {
  const [testing, setTesting] = useState(false);
  const [results, setResults] = useState(null);

  const runSpeedTest = () => {
    setTesting(true);
    setResults(null);

    // Simulate speed test
    setTimeout(() => {
      const downloadSpeed = (Math.random() * 100 + 50).toFixed(2); // Random between 50-150 Mbps
      const uploadSpeed = (Math.random() * 50 + 20).toFixed(2); // Random between 20-70 Mbps
      const ping = Math.floor(Math.random() * 30 + 10); // Random between 10-40 ms

      setResults({
        download: downloadSpeed,
        upload: uploadSpeed,
        ping: ping
      });
      setTesting(false);
      toast.success('Speed test completed!');
    }, 3000);
  };

  const getQualityRecommendation = (speed) => {
    if (speed >= 100) return { quality: 'Premium 4K Ultra HD', color: 'text-green-500' };
    if (speed >= 50) return { quality: 'Standard 4K', color: 'text-blue-500' };
    if (speed >= 25) return { quality: 'Full HD (1080p)', color: 'text-yellow-500' };
    if (speed >= 5) return { quality: 'HD (720p)', color: 'text-orange-500' };
    return { quality: 'SD (480p)', color: 'text-red-500' };
  };

  const speedRequirements = [
    { quality: 'SD (480p)', speed: '3 Mbps', description: 'Standard Definition' },
    { quality: 'HD (720p)', speed: '5 Mbps', description: 'High Definition' },
    { quality: 'Full HD (1080p)', speed: '25 Mbps', description: 'Full High Definition' },
    { quality: 'Ultra HD (4K)', speed: '50 Mbps', description: 'Ultra High Definition' },
  ];

  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-4xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Internet Speed Test
        </h1>
        <p className='text-center text-gray-400 mb-16'>
          Check if your connection is fast enough for streaming
        </p>

        {/* Speed Test Card */}
        <div className='bg-[#1a1a1a] p-8 rounded-lg mb-12 text-center'>
          {!results && !testing && (
            <div>
              <div className='mb-8'>
                <div className='w-32 h-32 mx-auto bg-gradient-to-br from-red-600 to-red-800 rounded-full flex items-center justify-center mb-4'>
                  <svg className='w-16 h-16' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M13 10V3L4 14h7v7l9-11h-7z' />
                  </svg>
                </div>
                <p className='text-gray-400'>
                  Click the button below to test your internet connection speed
                </p>
              </div>
              <button
                onClick={runSpeedTest}
                className='bg-red-600 hover:bg-red-700 px-8 py-3 rounded-lg transition-colors font-bold text-lg'
              >
                Start Speed Test
              </button>
            </div>
          )}

          {testing && (
            <div className='py-8'>
              <div className='w-32 h-32 mx-auto mb-6'>
                <div className='w-full h-full border-4 border-red-600 border-t-transparent rounded-full animate-spin'></div>
              </div>
              <p className='text-xl font-semibold mb-2'>Testing your connection...</p>
              <p className='text-gray-400'>This may take a few seconds</p>
            </div>
          )}

          {results && (
            <div className='py-8'>
              <div className='grid md:grid-cols-3 gap-8 mb-8'>
                <div>
                  <p className='text-gray-400 mb-2'>Download Speed</p>
                  <p className='text-4xl font-bold text-green-500'>{results.download}</p>
                  <p className='text-gray-500 text-sm'>Mbps</p>
                </div>
                <div>
                  <p className='text-gray-400 mb-2'>Upload Speed</p>
                  <p className='text-4xl font-bold text-blue-500'>{results.upload}</p>
                  <p className='text-gray-500 text-sm'>Mbps</p>
                </div>
                <div>
                  <p className='text-gray-400 mb-2'>Ping</p>
                  <p className='text-4xl font-bold text-yellow-500'>{results.ping}</p>
                  <p className='text-gray-500 text-sm'>ms</p>
                </div>
              </div>
              
              <div className='bg-[#0a0a0a] p-6 rounded-lg mb-6'>
                <p className='text-gray-400 mb-2'>Recommended Streaming Quality</p>
                <p className={`text-2xl font-bold ${getQualityRecommendation(parseFloat(results.download)).color}`}>
                  {getQualityRecommendation(parseFloat(results.download)).quality}
                </p>
              </div>

              <button
                onClick={runSpeedTest}
                className='bg-gray-700 hover:bg-gray-600 px-6 py-2 rounded transition-colors font-semibold'
              >
                Test Again
              </button>
            </div>
          )}
        </div>

        {/* Speed Requirements Table */}
        <div className='bg-[#1a1a1a] p-8 rounded-lg'>
          <h2 className='text-2xl font-bold mb-6'>Recommended Internet Speeds</h2>
          <div className='space-y-4'>
            {speedRequirements.map((req, index) => (
              <div key={index} className='flex justify-between items-center p-4 bg-[#0a0a0a] rounded-lg'>
                <div>
                  <p className='font-semibold'>{req.quality}</p>
                  <p className='text-sm text-gray-400'>{req.description}</p>
                </div>
                <p className='text-xl font-bold text-red-500'>{req.speed}</p>
              </div>
            ))}
          </div>
          <p className='text-sm text-gray-400 mt-6'>
            * These are minimum recommended speeds. Actual requirements may vary based on your device, number of simultaneous streams, and other factors.
          </p>
        </div>

        {/* Tips Section */}
        <div className='mt-12 bg-[#1a1a1a] p-8 rounded-lg'>
          <h2 className='text-2xl font-bold mb-6'>Tips for Better Streaming</h2>
          <ul className='space-y-3 text-gray-300'>
            <li className='flex items-start'>
              <span className='text-red-500 mr-3'>✓</span>
              <span>Use a wired Ethernet connection instead of Wi-Fi when possible</span>
            </li>
            <li className='flex items-start'>
              <span className='text-red-500 mr-3'>✓</span>
              <span>Close other applications that might be using bandwidth</span>
            </li>
            <li className='flex items-start'>
              <span className='text-red-500 mr-3'>✓</span>
              <span>Position your router closer to your streaming device</span>
            </li>
            <li className='flex items-start'>
              <span className='text-red-500 mr-3'>✓</span>
              <span>Limit the number of devices connected to your network</span>
            </li>
            <li className='flex items-start'>
              <span className='text-red-500 mr-3'>✓</span>
              <span>Contact your ISP if you consistently experience slow speeds</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default SpeedTest;
