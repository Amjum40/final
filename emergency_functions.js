// --- EMERGENCY MATCHING SYSTEM WITH HAVERSINE (5KM RADIUS) ---

// Haversine formula for accurate distance calculation
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
}

// Update user's location (for helpers to be discoverable)
function updateMyLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const user = Auth.getCurrentUser();
                if (!user) {
                    alert('Please log in first!');
                    return;
                }

                // Update user location in localStorage
                const users = JSON.parse(localStorage.getItem('sw_users') || '[]');
                const userIndex = users.findIndex(u => u.code === user.code);

                if (userIndex !== -1) {
                    users[userIndex].latitude = position.coords.latitude;
                    users[userIndex].longitude = position.coords.longitude;
                    users[userIndex].isAvailable = true;
                    users[userIndex].locationUpdated = new Date().toISOString();
                    localStorage.setItem('sw_users', JSON.stringify(users));

                    alert(`✅ Location updated!\nLat: ${position.coords.latitude.toFixed(4)}\nLng: ${position.coords.longitude.toFixed(4)}\n\nYou are now discoverable as a helper!`);
                    console.log('Location updated for user:', user.name, position.coords);
                }
            },
            (error) => {
                alert('❌ Failed to get location. Please enable location services.');
                console.error('Location error:', error);
            }
        );
    } else {
        alert('❌ Geolocation not supported by your browser');
    }
}

// Show incoming emergency requests within 5km
function showIncomingRequests() {
    const user = Auth.getCurrentUser();
    if (!user) {
        alert('Please log in first!');
        return;
    }

    // Check if user has location set
    const users = JSON.parse(localStorage.getItem('sw_users') || '[]');
    const currentUser = users.find(u => u.code === user.code);

    if (!currentUser || !currentUser.latitude || !currentUser.longitude) {
        alert('⚠️ Please update your location first!\n\nClick "📍 Update My Location" to become discoverable.');
        return;
    }

    // Get all pending emergency requests
    const allRequests = JSON.parse(localStorage.getItem('sw_sos_requests') || '[]');
    const pendingRequests = allRequests.filter(r => r.status === 'pending' && r.userId !== user.code);

    console.log(`Found ${pendingRequests.length} pending requests`);

    // Filter requests within 5km
    const nearbyRequests = [];
    pendingRequests.forEach(request => {
        if (request.location && request.location.lat && request.location.lng) {
            const distance = haversine(
                currentUser.latitude,
                currentUser.longitude,
                request.location.lat,
                request.location.lng
            );

            console.log(`Request from ${request.username}: ${distance.toFixed(2)} km away`);

            if (distance <= 5) {
                nearbyRequests.push({
                    ...request,
                    distance: distance.toFixed(2)
                });
            }
        }
    });

    // Sort by distance
    nearbyRequests.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

    // Display requests
    const container = document.getElementById('incoming-requests');
    const listDiv = document.getElementById('requests-list');

    if (nearbyRequests.length === 0) {
        listDiv.innerHTML = '<p style="color: #666; text-align: center; padding: 20px;">No emergency requests nearby right now. ✨</p>';
    } else {
        listDiv.innerHTML = nearbyRequests.map(req => `
            <div style="background: white; padding: 15px; border-radius: 12px; margin-bottom: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <div>
                        <strong style="color: #ef4444; font-size: 1.1em;">🆘 ${req.username}</strong>
                        <br><small style="color: #666;">${new Date(req.timestamp).toLocaleTimeString()}</small>
                        <br><strong style="color: #10b981;">${req.distance} km away</strong>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 8px;">
                        <button onclick="viewRequestOnMap(${req.location.lat}, ${req.location.lng})"
                                style="background: #a855f7; color: white; border: none; padding: 8px 12px; border-radius: 8px; cursor: pointer; font-size: 0.9em;">
                            🗺️ View
                        </button>
                        <button onclick="acceptEmergencyRequest('${req.id}', ${req.location.lat}, ${req.location.lng}, '${req.username}', ${req.distance})"
                                style="background: #10b981; color: white; border: none; padding: 8px 12px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.9em;">
                            ✅ Help
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
    }

    container.style.display = 'block';
}

function viewRequestOnMap(lat, lng) {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    window.open(mapsUrl, '_blank');
}

function acceptEmergencyRequest(requestId, reqLat, reqLng, requesterName, distance) {
    if (confirm(`Help ${requesterName}?\n\n📍 Distance: ${distance} km\n\nThis will:\n1. Mark the request as accepted\n2. Open Google Maps with directions`)) {
        const user = Auth.getCurrentUser();
        const users = JSON.parse(localStorage.getItem('sw_users') || '[]');
        const helper = users.find(u => u.code === user.code);

        // Mark request as accepted
        const requests = JSON.parse(localStorage.getItem('sw_sos_requests') || '[]');
        const requestIndex = requests.findIndex(r => r.id == requestId);

        if (requestIndex !== -1) {
            requests[requestIndex].status = 'accepted';
            requests[requestIndex].helperId = user.code;
            requests[requestIndex].helperName = user.name;
            requests[requestIndex].acceptedAt = new Date().toISOString();
            localStorage.setItem('sw_sos_requests', JSON.stringify(requests));

            console.log(`Request ${requestId} accepted by ${user.name}`);
        }

        // Open Google Maps with directions
        if (helper && helper.latitude && helper.longitude) {
            const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${helper.latitude},${helper.longitude}&destination=${reqLat},${reqLng}&travelmode=driving`;
            window.open(mapsUrl, '_blank');
        }

        // Refresh the list
        showIncomingRequests();

        alert(`✅ Request accepted! Opening directions to ${requesterName}...`);
    }
}

// Trigger emergency (requester side)
function triggerEmergency() {
    document.getElementById('e-status').textContent = "Getting your location... 📡";
    document.getElementById('sos-btn').style.animationDuration = '0.5s';

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const userLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };

                console.log('Emergency triggered at:', userLocation);

                // Show location
                document.getElementById('e-location').innerHTML = `
                    📍 Your location: ${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}
                    <br><a href="https://www.google.com/maps/search/?api=1&query=${userLocation.lat},${userLocation.lng}" 
                       target="_blank" style="color: #ec4899; text-decoration: underline;">View My Location on Map</a>
                `;

                // Broadcast emergency request
                const requestId = broadcastEmergencyRequest(userLocation);

                // Find and display nearby helpers
                findHelpersWithin5km(userLocation, requestId);
            },
            (error) => {
                console.error('Location error:', error);
                document.getElementById('e-status').textContent = "⚠️ Location access required to send emergency alert";
                alert('Please enable location services to use Emergency Support');
            }
        );
    } else {
        alert('❌ Geolocation not supported by your browser');
    }
}

function broadcastEmergencyRequest(location) {
    const user = Auth.getCurrentUser();
    const requestId = Date.now();

    const sosRequest = {
        id: requestId,
        userId: user ? user.code : 'anonymous',
        username: user ? user.name : 'Anonymous',
        location: location,
        timestamp: new Date().toISOString(),
        status: 'pending'
    };

    console.log('Broadcasting emergency request:', sosRequest);

    const requests = JSON.parse(localStorage.getItem('sw_sos_requests') || '[]');
    requests.push(sosRequest);
    localStorage.setItem('sw_sos_requests', JSON.stringify(requests));

    document.getElementById('e-status').textContent = "✅ Emergency broadcast sent! Finding helpers within 5km...";

    return requestId;
}

function findHelpersWithin5km(myLocation, requestId) {
    const allUsers = JSON.parse(localStorage.getItem('sw_users') || '[]');
    const currentUser = Auth.getCurrentUser();

    // Filter available helpers with location
    const availableHelpers = allUsers.filter(u =>
        u.isAvailable &&
        u.latitude &&
        u.longitude &&
        u.code !== (currentUser ? currentUser.code : null)
    );

    console.log(`Checking ${availableHelpers.length} available helpers`);

    // Calculate distances using Haversine
    const nearbyHelpers = [];
    availableHelpers.forEach(helper => {
        const distance = haversine(
            myLocation.lat,
            myLocation.lng,
            helper.latitude,
            helper.longitude
        );

        console.log(`${helper.name}: ${distance.toFixed(2)} km away`);

        if (distance <= 5) {
            nearbyHelpers.push({
                ...helper,
                distance: distance.toFixed(2)
            });
        }
    });

    // Sort by distance
    nearbyHelpers.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

    console.log(`Found ${nearbyHelpers.length} helpers within 5km`);

    // Display results
    setTimeout(() => {
        if (nearbyHelpers.length === 0) {
            document.getElementById('e-status').textContent = "😔 No helpers found within 5km";
            document.getElementById('e-helpers').innerHTML = `
                <div style="padding: 20px; text-align: center; color: #666;">
                    <p>⚠️ No available helpers nearby right now.</p>
                    <p style="font-size: 0.9em; margin-top: 10px;">Emergency services: <strong>112</strong></p>
                    <p style="font-size: 0.85em; margin-top: 5px; color: #999;">Your request is saved and nearby helpers will be notified when they come online.</p>
                </div>
            `;
        } else {
            document.getElementById('e-status').textContent = `💝 Found ${nearbyHelpers.length} helper(s) within 5km!`;
            displayNearbyHelpers(nearbyHelpers, myLocation);
        }
    }, 1500);
}

function displayNearbyHelpers(helpers, myLocation) {
    const list = document.getElementById('e-helpers');
    list.innerHTML = helpers.map(helper => `
        <div class="helper-item">
            <div>
                <strong>${helper.name}</strong>
                <span style="color: #10b981; font-size: 0.85em; margin-left: 8px;">● Available</span>
                <br><small>${helper.distance} km away</small>
            </div>
            <div style="display: flex; gap: 8px;">
                <button onclick="viewHelperLocation(${helper.latitude}, ${helper.longitude})"
                        style="background: #a855f7; color: white; border: none; padding: 8px 12px; border-radius: 8px; cursor: pointer; font-size: 0.9em;">
                    🗺️ Map
                </button>
                <button onclick="getDirectionsToHelper(${myLocation.lat}, ${myLocation.lng}, ${helper.latitude}, ${helper.longitude}, '${helper.name}', ${helper.distance})"
                        style="background: #ec4899; color: white; border: none; padding: 8px 15px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.9em;">
                    Get Directions
                </button>
            </div>
        </div>
    `).join('');
}

function viewHelperLocation(lat, lng) {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    window.open(mapsUrl, '_blank');
}

function getDirectionsToHelper(myLat, myLng, helperLat, helperLng, helperName, distance) {
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${myLat},${myLng}&destination=${helperLat},${helperLng}&travelmode=driving`;
    window.open(mapsUrl, '_blank');
    document.getElementById('e-status').textContent = `📍 Opening directions to ${helperName}...`;
}
